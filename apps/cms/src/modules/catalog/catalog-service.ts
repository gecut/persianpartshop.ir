import { APIError, type PayloadRequest } from 'payload'
import {
  StoredCatalogSettingsSchema,
  PublicCatalogBrowseSchema,
  PublicCatalogPageSchema,
  CatalogPreviewSchema,
  type CatalogSettings,
  type PublicCatalogBrowseInput,
  type CatalogInput,
  type PublicCatalogFamilyOption,
} from '@persianpart/contract/public-catalog'
import type { Media, Product, ProductsSelect } from '../../payload-types'
import { effectiveCatalogSort } from '@persianpart/contract'
import {
  compilePolicy,
  applyVisitorFilters,
  hasEmptyCriteria,
} from './catalog-policy'
import { mapPublicProduct, publicConfig, publicSortVisibility, toFamilyOption } from './catalog-mapper'
import { resolveQr } from './catalog-qr'
import { catalogQuerySQL } from './catalog-query-sql'
import { relationId } from '../../lib/relation-id'
import {
  CatalogQueryResultSchema,
  type CatalogQuery,
  type CatalogQueryResult,
} from './catalog-query-types'

const emptyFacets = () => ({
  categories: [],
  brands: [],
  dimensions: [],
  tags: [],
  colors: [],
  glazes: [],
  grades: [],
})
const unavailable = () =>
  new APIError('دریافت کاتالوگ ممکن نشد؛ دوباره تلاش کنید.', 503)
const projection = {
  name: true,
  fullName: true,
  sku: true,
  productType: true,
  category: true,
  brand: true,
  dimension: true,
  color: true,
  glaze: true,
  grade: true,
  tags: true,
  width: true,
  height: true,
  thicknessMm: true,
  unit: true,
  sqmPerCarton: true,
  piecesPerCarton: true,
  weight: true,
  secondary_unit: true,
  itemsPerPack: true,
  approxCoverage: true,
  richDescription: true,
  cover: true,
  gallery: true,
  family: true,
  updatedAt: true,
} as ProductsSelect
const { richDescription: _rich, cover: _cover, gallery: _gallery, ...familyProjection } = projection

export function createCatalogService(req: PayloadRequest) {
  async function loadSettings() {
    try {
      const doc = await req.payload.findGlobal({
        slug: 'catalog-settings',
        depth: 0,
        req,
        overrideAccess: false,
      })
      const result = StoredCatalogSettingsSchema.safeParse(doc.policy)
      if (!result.success || !doc.updatedAt) throw unavailable()
      return { settings: result.data, revision: doc.updatedAt }
    } catch {
      throw unavailable()
    }
  }
  async function query(input: CatalogQuery) {
    try {
      const adapter = req.payload.db as unknown as {
        pool: {
          query: (
            text: string,
            params: unknown[],
          ) => Promise<{ rows: { result: unknown }[] }>
        }
      }
      const sql = catalogQuerySQL(input)
      return CatalogQueryResultSchema.parse(
        (await adapter.pool.query(sql.text, sql.params)).rows[0]?.result,
      )
    } catch {
      throw unavailable()
    }
  }
  async function hydrate(
    rows: CatalogQueryResult['rows'],
    settings: CatalogSettings,
    select: ProductsSelect = projection,
    detail = false,
  ) {
    if (!rows.length)
      return {
        items: [] as ReturnType<typeof mapPublicProduct>[],
        byId: new Map<number, Product>(),
      }
    const result = await req.payload.find({
      collection: 'products',
      where: { id: { in: rows.map((row) => row.id) } },
      select,
      limit: rows.length,
      depth: 1,
      req,
      overrideAccess: false,
    })
    const byId = new Map(result.docs.map((product) => [product.id, product]))
    const items = rows.flatMap((row) => {
      const product = byId.get(row.id)
      return product ? [mapPublicProduct(product, row, settings, detail)] : []
    })
    return { items, byId }
  }
  async function config(settings: CatalogSettings) {
    async function media(id: number | null): Promise<Media | null> {
      if (id == null) return null
      try {
        return await req.payload.findByID({
          collection: 'media',
          id,
          depth: 0,
          req,
          overrideAccess: false,
        })
      } catch (error: unknown) {
        if (
          error &&
          typeof error === 'object' &&
          'status' in error &&
          error.status === 404
        )
          return null
        throw unavailable()
      }
    }
    const [fallback, share] = await Promise.all([
      media(settings.presentation.fallbackImage),
      media(settings.sharing.image),
    ])
    return publicConfig(settings, fallback, share)
  }
  async function browse(input: PublicCatalogBrowseInput) {
    const { settings, revision } = await loadSettings()
    if (
      (!settings.pricing.showPrice &&
        (input.minPrice != null || input.maxPrice != null)) ||
      (input.sort != null &&
        effectiveCatalogSort(input.sort, publicSortVisibility(settings)) !== input.sort) ||
      (settings.stock.mode === 'hidden' && input.inStock)
    ) {
      throw new APIError('این فیلتر در کاتالوگ فعال نیست.', 400)
    }
    const publicSettings = await config(settings)
    if (settings.paused)
      return PublicCatalogPageSchema.parse({
        state: 'paused',
        revision,
        config: publicSettings,
        items: [],
        facets: emptyFacets(),
        total: 0,
        page: input.page,
        limit: input.limit,
        hasMore: false,
      })
    const policy = compilePolicy(settings)
    const [data, facets] = await Promise.all([
      query({
        policy: applyVisitorFilters(policy, input),
        mode: 'browse',
        page: input.page,
        limit: input.limit,
        sort: input.sort ?? publicSettings.sort,
      }),
      query({ policy, mode: 'facets', limit: 1 }),
    ])
    return PublicCatalogPageSchema.parse({
      state: 'active',
      revision,
      config: publicSettings,
      items: (await hydrate(data.rows, settings)).items,
      facets: facets.facets,
      total: data.total,
      page: input.page,
      limit: input.limit,
      hasMore: input.page * input.limit < data.total,
    })
  }
  return {
    bootstrap: () => browse(PublicCatalogBrowseSchema.parse({})),
    browse,
    product: async (input: CatalogInput<'product'>) => {
      const { settings } = await loadSettings()
      if (settings.paused)
        throw new APIError('محصول در کاتالوگ موجود نیست.', 404, {
          code: 'CATALOG_NOT_FOUND',
        })
      const policy = compilePolicy(settings)
      const data = await query({
        policy,
        mode: 'browse',
        productId: input.id,
        limit: 1,
      })
      const { items: products, byId } = await hydrate(data.rows, settings, projection, true)
      if (!products[0])
        throw new APIError('محصول در کاتالوگ موجود نیست.', 404, {
          code: 'CATALOG_NOT_FOUND',
        })
      const familyId = relationId(byId.get(input.id)?.family)
      const loadFamilyOptions = async (): Promise<PublicCatalogFamilyOption[]> => {
        if (familyId == null) return []
        const familyData = await query({
          policy,
          mode: 'browse',
          familyId,
          limit: 100,
          page: 1,
          sort: 'default',
        })
        if (familyData.total > 100) throw unavailable()
        const { items } = await hydrate(familyData.rows, settings, familyProjection)
        return items.map(toFamilyOption)
      }
      const [publicSettings, familyOptions] = await Promise.all([
        config(settings),
        loadFamilyOptions(),
      ])
      return { product: products[0], config: publicSettings, familyOptions }
    },
    qr: async (input: CatalogInput<'qr'>) => {
      const { settings } = await loadSettings()
      return resolveQr(
        {
          findByToken: async (token) => {
            const result = await req.payload.find({
              collection: 'qr-codes',
              where: { token: { equals: token } },
              limit: 1,
              depth: 0,
              req,
              overrideAccess: false,
            })
            return result.docs[0] ?? null
          },
          isPublished: async (productId) => {
            if (settings.paused) return false
            const data = await query({ policy: compilePolicy(settings), mode: 'browse', productId, limit: 1 })
            return data.rows.length > 0
          },
        },
        input.token,
      )
    },
    preview: async (settings: CatalogSettings, productId?: number) => {
      const result = await query({
        policy: compilePolicy({ ...settings, paused: false }),
        mode: 'browse',
        limit: 6,
      })
      const explain =
        productId == null
          ? null
          : (
              await query({
                policy: compilePolicy(settings),
                mode: 'explain',
                productId,
                limit: 1,
              })
            ).explain
      return CatalogPreviewSchema.parse({
        matchedCount: result.total,
        publishedCount: settings.paused ? 0 : result.total,
        emptyFilteredIsAll:
          settings.base === 'filtered' && hasEmptyCriteria(settings),
        sample: (await hydrate(result.rows, settings)).items,
        explain,
      })
    },
  }
}
