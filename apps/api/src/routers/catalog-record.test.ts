import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Mock } from 'bun:test'
import { call } from '@orpc/server'
import { CatalogRecordSchema } from '@persianpart/contract'
import type { Product } from '@persianpart/cms/types'
import { sdk } from '../lib/payload'
import type { Context } from '../rpc/context'
import { catalog } from './catalog'
import { catalogRecord } from './catalog-sync'
import { familyIdOf } from './catalog.helpers'

function createProductFixture(family: Product['family'] = null): Product {
  return {
    id: 101,
    sku: 'IR-TEST-001',
    name: 'آلاوس طوسی مات',
    slug: 'alaves-grey-matte',
    createdAt: '2026-11-21T00:00:00.000Z',
    updatedAt: '2026-11-21T00:00:00.000Z',
    inventorySqm: 120,
    stockCartons: 40,
    availability: 'available',
    basePricePerSqm: 500000,
    family,
  } as unknown as Product
}

const mockContext = {
  user: { id: 1, role: 'customer' },
} as unknown as Context

const mockScope = {
  permissions: {
    markupPercent: 0,
    hideExactStock: false,
    canUseProductQr: false,
    allowedCategoryIds: [],
    disableOrdering: false,
  },
  scopeKey: 'test-scope-key',
}

describe('familyIdOf helper', () => {
  test('returns positive integer when input is a positive number', () => {
    expect(familyIdOf(7)).toBe(7)
    expect(familyIdOf(1)).toBe(1)
  })

  test('returns id when input is a populated object', () => {
    expect(familyIdOf({ id: 7, name: 'آلاوس' } as unknown as Product['family'])).toBe(7)
    expect(familyIdOf({ id: '7' } as unknown as Product['family'])).toBe(7)
  })

  test('returns null for null or undefined', () => {
    expect(familyIdOf(null)).toBeNull()
    expect(familyIdOf(undefined)).toBeNull()
  })

  test('returns null for non-positive or invalid values', () => {
    expect(familyIdOf(0 as unknown as Product['family'])).toBeNull()
    expect(familyIdOf(-1 as unknown as Product['family'])).toBeNull()
    expect(familyIdOf(3.14 as unknown as Product['family'])).toBeNull()
    expect(familyIdOf({ id: 0 } as unknown as Product['family'])).toBeNull()
    expect(familyIdOf({ id: -5 } as unknown as Product['family'])).toBeNull()
    expect(familyIdOf({ id: null } as unknown as Product['family'])).toBeNull()
    expect(familyIdOf({} as unknown as Product['family'])).toBeNull()
  })
})

describe('catalogRecord familyId derivation and isolation', () => {
  test('derives familyId when family is a numeric ID', () => {
    const product = createProductFixture(7)
    const record = catalogRecord(product, mockContext, mockScope)
    expect(record.familyId).toBe(7)
  })

  test('derives familyId from populated family object and strips raw family key', () => {
    const populatedFamily = { id: 7, name: 'آلاوس' } as unknown as Product['family']
    const product = createProductFixture(populatedFamily)
    const record = catalogRecord(product, mockContext, mockScope)
    expect(record.familyId).toBe(7)
    expect('family' in record).toBe(false)
    expect((record as Record<string, unknown>).family).toBeUndefined()
  })

  test('sets familyId to null when family is null', () => {
    const product = createProductFixture(null)
    const record = catalogRecord(product, mockContext, mockScope)
    expect(record.familyId).toBeNull()
    expect('family' in record).toBe(false)
  })

  test('sets familyId to null when family is undefined', () => {
    const product = createProductFixture(undefined)
    const record = catalogRecord(product, mockContext, mockScope)
    expect(record.familyId).toBeNull()
    expect('family' in record).toBe(false)
  })

  test('CatalogRecordSchema parses legacy records without familyId and rejects invalid familyId', () => {
    const baseRecord = {
      id: 1,
      sku: 'SKU-LEGACY',
      name: 'Legacy Product',
      slug: 'legacy-product',
      createdAt: '2026-01-01T00:00:00.000Z',
      inventorySqm: 0,
      stockCartons: 0,
      availability: 'out_of_stock',
      finalCustomerPricePerSqm: 0,
    }

    const parsedLegacy = CatalogRecordSchema.parse(baseRecord)
    expect(parsedLegacy.familyId).toBeUndefined()

    const parsedNull = CatalogRecordSchema.parse({ ...baseRecord, familyId: null })
    expect(parsedNull.familyId).toBeNull()

    const parsedPositive = CatalogRecordSchema.parse({ ...baseRecord, familyId: 7 })
    expect(parsedPositive.familyId).toBe(7)

    expect(() => CatalogRecordSchema.parse({ ...baseRecord, familyId: 0 })).toThrow()
    expect(() => CatalogRecordSchema.parse({ ...baseRecord, familyId: -1 })).toThrow()
    expect(() => CatalogRecordSchema.parse({ ...baseRecord, familyId: 1.5 })).toThrow()
  })
})

describe('catalogRecord tile specs, computed fullName, and supplyWarehouses', () => {
  test('maps fullName as name, preserves baseName, glaze, thicknessMm, color, dimension, and supplyWarehouses without duplicating dimension', () => {
    const product = {
      ...createProductFixture(7),
      name: 'آلاوس',
      fullName: 'آلاوس قهوه‌ای تیره مات 60×120',
      productType: 'tile',
      color: 'قهوه‌ای تیره',
      glaze: 'matte',
      thicknessMm: 10.5,
      dimension: { id: 4, name: '60×120', width: 60, height: 120 },
      width: 60,
      height: 120,
      hasSupplySource: true,
      supplyWarehouses: [{ id: 3, code: 'FACTORY', name: 'انبار کارخانه' }],
    } as unknown as Product

    const record = catalogRecord(product, mockContext, mockScope)

    expect(record.name).toBe('آلاوس قهوه‌ای تیره مات 60×120')
    expect(record.baseName).toBe('آلاوس')
    expect(record.fullName).toBe('آلاوس قهوه‌ای تیره مات 60×120')
    expect(record.color).toBe('قهوه ای تیره')
    expect(record.glaze).toBe('matte')
    expect(record.thicknessMm).toBe(10.5)
    expect(record.dimension).toEqual({ id: 4, name: '60×120', width: 60, height: 120 })
    expect(record.hasSupplySource).toBe(true)
    expect(record.supplyWarehouses).toEqual([{ id: 3, code: 'FACTORY', name: 'انبار کارخانه' }])
    expect(record.name.match(/60×120/g)).toHaveLength(1)
  })

  test('maps other products with name equal to baseName and nullable tile-only specs', () => {
    const product = {
      ...createProductFixture(null),
      name: 'چسب پودری ۲۰ کیلویی',
      fullName: 'چسب پودری ۲۰ کیلویی',
      productType: 'other',
      color: null,
      glaze: null,
      thicknessMm: null,
      hasSupplySource: false,
      supplyWarehouses: [],
    } as unknown as Product

    const record = catalogRecord(product, mockContext, mockScope)

    expect(record.name).toBe('چسب پودری ۲۰ کیلویی')
    expect(record.baseName).toBe('چسب پودری ۲۰ کیلویی')
    expect(record.fullName).toBe('چسب پودری ۲۰ کیلویی')
    expect(record.glaze).toBeNull()
    expect(record.thicknessMm).toBeNull()
    expect(record.supplyWarehouses).toEqual([])
  })
})

describe('catalog.list and catalog.browse filters and projection', () => {
  let findSpy: Mock<(options: { collection: string; where?: Record<string, unknown>; select?: Record<string, unknown> }) => Promise<unknown>>
  let fetchSpy: Mock<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>

  const authedContext = {
    user: { id: 1, role: 'customer' },
    accountDocument: {
      id: 1,
      status: 'active',
      customerType: { id: 1, markupPercent: 0 },
      allowedCategories: [],
      hideExactStock: false,
      disableOrdering: false,
      canUseProductQr: false,
    },
    jwtPayload: null,
    req: new Request('http://api.test/rpc'),
  } as unknown as Context

  beforeEach(() => {
    findSpy = spyOn(sdk, 'find') as unknown as typeof findSpy
    fetchSpy = spyOn(globalThis, 'fetch') as unknown as typeof fetchSpy
  })

  afterEach(() => {
    findSpy.mockRestore()
    fetchSpy.mockRestore()
  })

  test('catalog.list searches fullName/name with OR and filters by glaze value or Persian label', async () => {
    let capturedWhere: Record<string, unknown> | undefined

    findSpy.mockImplementation(async (options) => {
      if (options.collection === 'products') {
        capturedWhere = options.where
        return {
          docs: [
            {
              ...createProductFixture(null),
              id: 201,
              name: 'کلکته',
              fullName: 'کلکته سفید پولیش 80×80',
              productType: 'tile',
              sqmPerCarton: 1.28,
              color: 'سفید',
              glaze: 'polish',
              thicknessMm: 11,
            },
          ],
          totalDocs: 1,
          hasNextPage: false,
        }
      }
      if (options.collection === 'warehouse-stock' && JSON.stringify(options.where).includes('inquiry')) {
        return {
          docs: [{ product: 201, warehouse: { id: 4, code: 'INQ-4', name: 'انبار استعلامی ۴' } }],
          hasNextPage: false,
        }
      }
      return { docs: [], hasNextPage: false }
    })

    const res = await call(
      catalog.list,
      { search: 'کلکته', glaze: 'پولیش', color: 'قهوه‌ای تیره' },
      { context: authedContext }
    )

    expect(capturedWhere?.or).toEqual([
      { fullName: { contains: 'کلکته' } },
      { name: { contains: 'کلکته' } },
    ])
    expect(capturedWhere?.glaze).toEqual({ equals: 'polish' })
    expect(capturedWhere?.color).toEqual({ equals: 'قهوه ای تیره' })
    expect(res.items[0]?.name).toBe('کلکته سفید پولیش 80×80')
    expect(res.items[0]?.baseName).toBe('کلکته')
    expect(res.items[0]?.glaze).toBe('polish')
    expect(res.items[0]?.thicknessMm).toBe(11)
    expect(res.items[0]?.supplyWarehouses).toEqual([{ id: 4, code: 'INQ-4', name: 'انبار استعلامی ۴' }])
  })

  test('catalog.list returns empty pagination for unknown enum filters without calling Payload', async () => {
    for (const filters of [
      { color: 'رنگ خارج از فهرست' },
      { glaze: 'unknown-finish' },
      { grade: 'unknown-grade' },
    ]) {
      const result = await call(catalog.list, { ...filters, page: 2, limit: 10 }, { context: authedContext })
      expect(result).toEqual({ items: [], total: 0, page: 2, limit: 10, totalPages: 1 })
    }
    expect(findSpy).not.toHaveBeenCalled()
  })

  test('catalog.browse forwards glazes filter and hydrates fullName, glaze, thicknessMm, and supplyWarehouses', async () => {
    let postedBody: Record<string, unknown> | undefined
    let productSelect: Record<string, unknown> | undefined

    fetchSpy.mockImplementation(async (_input, init) => {
      postedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return Response.json({ ids: [301], total: 1 })
    })

    findSpy.mockImplementation(async (options) => {
      if (options.collection === 'products') {
        productSelect = options.select
        return {
          docs: [
            {
              ...createProductFixture(12),
              id: 301,
              name: 'پالرمو',
              fullName: 'پالرمو بژ نانو پولیش 60×120',
              productType: 'tile',
              sqmPerCarton: 1.44,
              color: 'بژ',
              glaze: 'nano_polish',
              thicknessMm: 9.5,
            },
          ],
          hasNextPage: false,
        }
      }
      if (options.collection === 'warehouse-stock' && JSON.stringify(options.where).includes('inquiry')) {
        return {
          docs: [{ product: 301, warehouse: { id: 6, code: 'W6', name: 'انبار کارخانه یزد' } }],
          hasNextPage: false,
        }
      }
      return { docs: [], hasNextPage: false }
    })

    const browseRes = await call(
      catalog.browse,
      { glazes: ['nano_polish'], page: 1, limit: 24 },
      { context: authedContext }
    )

    expect(postedBody?.glazes).toEqual(['nano_polish'])
    expect(productSelect?.fullName).toBe(true)
    expect(productSelect?.glaze).toBe(true)
    expect(productSelect?.thicknessMm).toBe(true)
    expect(browseRes.items[0]?.name).toBe('پالرمو بژ نانو پولیش 60×120')
    expect(browseRes.items[0]?.baseName).toBe('پالرمو')
    expect(browseRes.items[0]?.glaze).toBe('nano_polish')
    expect(browseRes.items[0]?.thicknessMm).toBe(9.5)
    expect(browseRes.items[0]?.supplyWarehouses).toEqual([
      { id: 6, code: 'W6', name: 'انبار کارخانه یزد' },
    ])
  })

  const postedSort = async (input: Record<string, unknown>, hideExactStock = false) => {
    let postedBody: Record<string, unknown> | undefined
    fetchSpy.mockImplementation(async (_input, init) => {
      postedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return Response.json({ ids: [], total: 0 })
    })
    findSpy.mockImplementation(async () => ({ docs: [], hasNextPage: false }))
    const context = { ...authedContext, accountDocument: { ...(authedContext as unknown as { accountDocument: object }).accountDocument, hideExactStock } } as unknown as Context
    await call(catalog.browse, { page: 1, limit: 24, ...input }, { context })
    return postedBody?.sort
  }

  test('catalog.browse forwards a stock sort for a user who sees stock', async () => {
    expect(await postedSort({ sort: 'most_stock' })).toBe('most_stock')
  })

  test('catalog.browse ignores a stock sort for a user with hidden stock', async () => {
    expect(await postedSort({ sort: 'most_stock' }, true)).toBe('default')
  })

  test('catalog.browse ignores a stock sort in supply mode', async () => {
    expect(await postedSort({ sort: 'least_stock', supplyMode: true })).toBe('default')
  })
})
