import { CatalogMediaSchema } from './media'
import { SupplyWarehouseSchema } from './supply-request'
import { oc } from '@orpc/contract'
import { openapi } from '@orpc/openapi'
import { z } from 'zod'
import {
  EntityIdSchema,
  PaginationInputSchema,
  SlugSchema,
  StandardErrorDataSchema,
  createPaginatedResponseSchema,
} from './common'
import { CatalogSortSchema, gradeRank } from './catalog-sort'

export * from './catalog-sort'

export const PRODUCT_GLAZE_OPTIONS = [
  { value: 'matte', label: 'مات' },
  { value: 'matte_punch', label: 'مات پانچ' },
  { value: 'matte_porcelain', label: 'مات پرسلان' },
  { value: 'matte_punch_porcelain', label: 'مات پانچ پرسلان' },
  { value: 'polish', label: 'پولیش' },
  { value: 'polish_punch', label: 'پولیش پانچ' },
  { value: 'trans', label: 'ترانس' },
  { value: 'trans_punch', label: 'ترانس پانچ' },
  { value: 'semi_polish', label: 'سمی پولیش' },
  { value: 'super_polish', label: 'سوپر پولیش' },
  { value: 'nano_polish', label: 'نانو پولیش' },
  { value: 'silky', label: 'ابریشمی' },
  { value: 'leather', label: 'چرمی' },
  { value: 'glossy', label: 'براق' },
] as const

export const PRODUCT_GLAZE_VALUES = [
  'matte',
  'matte_punch',
  'matte_porcelain',
  'matte_punch_porcelain',
  'polish',
  'polish_punch',
  'trans',
  'trans_punch',
  'semi_polish',
  'super_polish',
  'nano_polish',
  'silky',
  'leather',
  'glossy',
] as const

export const ProductGlazeSchema = z.enum(PRODUCT_GLAZE_VALUES)
export type ProductGlaze = z.infer<typeof ProductGlazeSchema>

/** Glaze families shown as grouped chips in the filter drawer. */
export const PRODUCT_GLAZE_GROUPS = [
  { label: 'مات', values: ['matte', 'matte_punch', 'matte_porcelain', 'matte_punch_porcelain'] },
  { label: 'پولیش', values: ['polish', 'polish_punch', 'semi_polish', 'super_polish', 'nano_polish'] },
  { label: 'ترانس', values: ['trans', 'trans_punch'] },
  { label: 'سایر', values: ['silky', 'leather', 'glossy'] },
] as const satisfies readonly { label: string; values: readonly ProductGlaze[] }[]

export function glazeLabel(value: string | null | undefined): string {
  const trimmed = value?.trim()
  if (!trimmed) return ''
  return PRODUCT_GLAZE_OPTIONS.find((option) => option.value === trimmed)?.label ?? ''
}

export const PRODUCT_COLOR_VALUES = [
  'سفید',
  'صدفی',
  'صدفی روشن',
  'شیری',
  'شیری روشن',
  'کرم',
  'کرم روشن',
  'کرم تیره',
  'بژ',
  'بژ روشن',
  'نسکافه ای',
  'نسکافه ای روشن',
  'طوسی',
  'طوسی روشن',
  'طوسی تیره',
  'طوسی خیلی تیره',
  'خاکستری',
  'گریژ',
  'ذغالی',
  'نوک مدادی',
  'مشکی',
  'قهوه ای',
  'قهوه ای روشن',
  'قهوه ای تیره',
  'شکلاتی',
  'آبی',
  'آبی روشن',
  'آبی تیره',
  'سرمه ای',
  'سرمه ای تیره',
  'فیروزه ای',
  'گل آبی',
  'سبز',
  'سبز روشن',
  'سبز تیره',
  'قرمز',
  'قرمز تیره',
  'زرشکی',
  'صورتی',
  'گلد',
  'طلایی',
] as const

export const ProductColorSchema = z.enum(PRODUCT_COLOR_VALUES)
export type ProductColor = z.infer<typeof ProductColorSchema>

export const PRODUCT_COLOR_OPTIONS: readonly { value: ProductColor; label: ProductColor }[] =
  PRODUCT_COLOR_VALUES.map((color) => ({ value: color, label: color }))

export function normalizeProductColor(value: string | null | undefined): string | null {
  if (value == null) return null
  const normalized = value
    .normalize('NFC')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u200d\s]+/g, ' ')
    .trim()
  return normalized.length > 0 ? normalized : null
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

/** Thickness label shared by the computed name and product cards, e.g. `۱۵ میلی‌متر`; empty when unset. */
export function formatThicknessMm(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return ''
  const digits = String(Math.round(value * 100) / 100)
    .replace(/\d/g, (digit) => PERSIAN_DIGITS.charAt(Number(digit)))
    .replace('.', '٫')
  return `${digits} میلی‌متر`
}

export function computeProductFullName(input: {
  productType?: 'tile' | 'other' | null
  name: string
  color?: string | null
  glaze?: string | null
  dimensionName?: string | null
  thicknessMm?: number | null
}): string {
  if (input.productType === 'other') {
    return input.name.trim()
  }

  const parts = [
    input.name,
    normalizeProductColor(input.color),
    glazeLabel(input.glaze),
    input.dimensionName,
    formatThicknessMm(input.thicknessMm),
  ]
    .map((part) => part?.replace(/\s+/g, ' ').trim() ?? '')
    .filter((part) => part.length > 0)

  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * Product card title: the computed full name without its thickness suffix.
 * Grade is never part of the full name; thickness is only its trailing part.
 */
export function productCardName(fullName: string, thicknessMm: number | null | undefined): string {
  const name = fullName.trim()
  const suffix = formatThicknessMm(thicknessMm)
  if (!suffix || !name.endsWith(suffix)) return name
  return name.slice(0, -suffix.length).trim() || name
}

export interface FamilyOrderKey {
  id: string | number
  name: string
  width: number | null
  height: number | null
  grade: string | null | undefined
}
const nullsLast = (a: number | null, b: number | null) =>
  a === b ? 0 : a == null ? 1 : b == null ? -1 : a - b
/** Family member order shared by Web and Catalog: name, width, height, grade, then id. */
export function compareFamilyOrder(a: FamilyOrderKey, b: FamilyOrderKey): number {
  return (
    a.name.localeCompare(b.name, 'fa') ||
    nullsLast(a.width, b.width) ||
    nullsLast(a.height, b.height) ||
    (gradeRank(a.grade) === gradeRank(b.grade) ? 0 : gradeRank(a.grade) - gradeRank(b.grade)) ||
    Number(a.id) - Number(b.id) ||
    String(a.id).localeCompare(String(b.id))
  )
}

// ============================================================================
// 1. Automotive Spare Parts Schemas
// ============================================================================

export const PartSchema = z.object({
  id: z.string(),
  partNumber: z.string(),
  nameFa: z.string(),
  nameEn: z.string(),
  category: z.string(),
  vehicleBrand: z.string(),
  vehicleModels: z.array(z.string()),
  priceTomans: z.number(),
  stock: z.number(),
  isOriginal: z.boolean(),
})

export type Part = z.infer<typeof PartSchema>

// ============================================================================
// 2. Category Schemas
// ============================================================================

export const CategorySchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1, 'نام دسته‌بندی الزامی است'),
  slug: SlugSchema,
  ordering: z.number().int().default(0),
  parentId: EntityIdSchema.optional().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export type Category = z.infer<typeof CategorySchema>

export const CreateCategoryInputSchema = z.object({
  name: z.string().min(1, 'نام دسته‌بندی الزامی است'),
  slug: SlugSchema,
  ordering: z.number().int().default(0),
  parentId: EntityIdSchema.optional().nullable(),
  isActive: z.boolean().default(true),
})

export type CreateCategoryInput = z.infer<typeof CreateCategoryInputSchema>

export const UpdateCategoryInputSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1).optional(),
  slug: SlugSchema.optional(),
  ordering: z.number().int().optional(),
  parentId: EntityIdSchema.optional().nullable(),
  isActive: z.boolean().optional(),
})

export type UpdateCategoryInput = z.infer<typeof UpdateCategoryInputSchema>

// ============================================================================
// 3. Brand Schemas
// ============================================================================

export const BrandSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1, 'نام برند الزامی است'),
  slug: SlugSchema,
  logo: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export type Brand = z.infer<typeof BrandSchema>

export const CreateBrandInputSchema = z.object({
  name: z.string().min(1, 'نام برند الزامی است'),
  slug: SlugSchema,
  logo: z.string().optional().nullable(),
  isActive: z.boolean().default(true),
})

export type CreateBrandInput = z.infer<typeof CreateBrandInputSchema>

export const UpdateBrandInputSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1).optional(),
  slug: SlugSchema.optional(),
  logo: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
})

export type UpdateBrandInput = z.infer<typeof UpdateBrandInputSchema>

// ============================================================================
// 4. Tag Schemas
// ============================================================================

export const TagSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1, 'نام تگ الزامی است'),
  slug: SlugSchema,
  isActive: z.boolean().default(true),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export type Tag = z.infer<typeof TagSchema>

export const CreateTagInputSchema = z.object({
  name: z.string().min(1, 'نام تگ الزامی است'),
  slug: SlugSchema,
  isActive: z.boolean().default(true),
})

export type CreateTagInput = z.infer<typeof CreateTagInputSchema>

export const UpdateTagInputSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1).optional(),
  slug: SlugSchema.optional(),
  isActive: z.boolean().optional(),
})

export type UpdateTagInput = z.infer<typeof UpdateTagInputSchema>

// ============================================================================
// 4.5 Dimension Schemas
// ============================================================================

export const DimensionSchema = z.object({
  id: z.number(),
  name: z.string(),
  width: z.number(),
  height: z.number(),
  slug: z.string(),
  isActive: z.boolean().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}).passthrough()

export type Dimension = z.infer<typeof DimensionSchema>

export const CreateDimensionInputSchema = z.object({
  name: z.string().min(1, 'عنوان بعد الزامی است'),
  width: z.number().positive('عرض باید عددی مثبت باشد'),
  height: z.number().positive('طول باید عددی مثبت باشد'),
  slug: SlugSchema,
  isActive: z.boolean().default(true),
})

export type CreateDimensionInput = z.infer<typeof CreateDimensionInputSchema>

export const UpdateDimensionInputSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1).optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  slug: SlugSchema.optional(),
  isActive: z.boolean().optional(),
})

export type UpdateDimensionInput = z.infer<typeof UpdateDimensionInputSchema>

// ============================================================================
// 5. Product Specifications & Quality Schemas
// ============================================================================

export const ProductDimensionsSchema = z.object({
  width: z.number().positive('عرض باید عددی مثبت باشد'),
  height: z.number().positive('طول باید عددی مثبت باشد'),
})

export type ProductDimensions = z.infer<typeof ProductDimensionsSchema>

export const ProductCompletenessSchema = z.object({
  score: z.number().int().min(0).max(100),
  isComplete: z.boolean(),
  missingCritical: z.array(z.string()),
  missingRecommended: z.array(z.string()),
})

export type ProductCompleteness = z.infer<typeof ProductCompletenessSchema>

export const ProductThicknessMmSchema = z.number().positive().max(200)
export type ProductThicknessMm = z.infer<typeof ProductThicknessMmSchema>

export const ProductSchema = z.object({
  id: EntityIdSchema,
  sku: z.string().trim().min(1, 'کد کالا (SKU) الزامی است'),
  name: z.string().trim().min(1, 'نام کالا الزامی است'),
  baseName: z.string().optional().nullable(),
  fullName: z.string().optional().nullable(),
  slug: SlugSchema,

  productType: z.enum(['tile', 'other']).default('tile'),

  categoryId: EntityIdSchema.optional().nullable(),
  brandId: EntityIdSchema.optional().nullable(),

  color: z.string().optional().nullable(),
  glaze: ProductGlazeSchema.nullable().optional(),
  grade: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),

  width: z.number().positive('عرض کاشی (cm) الزامی است').optional().nullable(),
  height: z.number().positive('طول کاشی (cm) الزامی است').optional().nullable(),
  thicknessMm: ProductThicknessMmSchema.nullable().optional(),

  piecesPerCarton: z.number().int().positive('تعداد در کارتن الزامی است').optional().nullable(),
  sqmPerCarton: z.number().positive('متراژ هر کارتن الزامی است').optional().nullable(),

  unit: z.enum(['bag', 'bucket', 'pack', 'piece', 'kg', 'liter', 'can', 'branch', 'box', 'roll', 'm2']).optional().nullable(),
  secondary_unit: z.enum(['meter', 'kg', 'cm', 'g', 'm']).or(z.string()).optional().nullable(),
  weight: z.number().nonnegative().optional().nullable(),
  itemsPerPack: z.number().int().positive().optional().nullable(),
  approxCoverage: z.string().optional().nullable(),

  cover: z.string().optional().nullable(),
  gallery: z.array(z.string()).default([]),
  richDescription: z.string().optional().nullable(),

  basePricePerSqm: z.number().nonnegative('قیمت پایه الزامی است').default(0),
  inventorySqm: z.number().nonnegative('موجودی الزامی است').default(0),

  isActive: z.boolean().default(true),
  hideExactStock: z.boolean().optional(),
  completeness: ProductCompletenessSchema.optional(),

  createdAt: z.string(),
  updatedAt: z.string(),
})

export type Product = z.infer<typeof ProductSchema>

export const CreateProductInputSchema = z.object({
  sku: z.string().trim().min(1, 'کد SKU الزامی است'),
  name: z.string().trim().min(1, 'نام کالا الزامی است'),
  baseName: z.string().optional().nullable(),
  fullName: z.string().optional().nullable(),
  slug: SlugSchema,
  productType: z.enum(['tile', 'other']).default('tile'),
  categoryId: EntityIdSchema.optional().nullable(),
  brandId: EntityIdSchema.optional().nullable(),
  color: z.string().optional().nullable(),
  glaze: ProductGlazeSchema.nullable().optional(),
  grade: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),
  width: z.number().positive().optional().nullable(),
  height: z.number().positive().optional().nullable(),
  thicknessMm: ProductThicknessMmSchema.nullable().optional(),
  piecesPerCarton: z.number().int().positive().optional().nullable(),
  sqmPerCarton: z.number().positive().optional().nullable(),
  unit: z.enum(['bag', 'bucket', 'pack', 'piece', 'kg', 'liter', 'can', 'branch', 'box', 'roll', 'm2']).optional().nullable(),
  secondary_unit: z.enum(['meter', 'kg', 'cm', 'g', 'm']).or(z.string()).optional().nullable(),
  weight: z.number().nonnegative().optional().nullable(),
  itemsPerPack: z.number().int().positive().optional().nullable(),
  approxCoverage: z.string().optional().nullable(),
  cover: z.string().optional().nullable(),
  gallery: z.array(z.string()).default([]),
  richDescription: z.string().optional().nullable(),
  basePricePerSqm: z.number().nonnegative().default(0),
  inventorySqm: z.number().nonnegative().default(0),
  isActive: z.boolean().default(true),
})

export type CreateProductInput = z.infer<typeof CreateProductInputSchema>

export const UpdateProductInputSchema = z.object({
  id: EntityIdSchema,
  name: z.string().min(1).optional(),
  baseName: z.string().optional().nullable(),
  fullName: z.string().optional().nullable(),
  slug: SlugSchema.optional(),
  productType: z.enum(['tile', 'other']).optional(),
  categoryId: EntityIdSchema.optional().nullable(),
  brandId: EntityIdSchema.optional().nullable(),
  color: z.string().optional().nullable(),
  glaze: ProductGlazeSchema.nullable().optional(),
  grade: z.string().optional().nullable(),
  tags: z.array(z.string()).optional(),
  width: z.number().positive().optional().nullable(),
  height: z.number().positive().optional().nullable(),
  thicknessMm: ProductThicknessMmSchema.nullable().optional(),
  piecesPerCarton: z.number().int().positive().optional().nullable(),
  sqmPerCarton: z.number().positive().optional().nullable(),
  unit: z.enum(['bag', 'bucket', 'pack', 'piece', 'kg', 'liter', 'can', 'branch', 'box', 'roll', 'm2']).optional().nullable(),
  secondary_unit: z.enum(['meter', 'kg', 'cm', 'g', 'm']).or(z.string()).optional().nullable(),
  weight: z.number().nonnegative().optional().nullable(),
  itemsPerPack: z.number().int().positive().optional().nullable(),
  approxCoverage: z.string().optional().nullable(),
  cover: z.string().optional().nullable(),
  gallery: z.array(z.string()).optional(),
  richDescription: z.string().optional().nullable(),
  basePricePerSqm: z.number().nonnegative().optional(),
  inventorySqm: z.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
})

export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>

export const ProductFilterInputSchema = PaginationInputSchema.extend({
  search: z.string().optional(),
  categoryId: EntityIdSchema.optional(),
  brandId: EntityIdSchema.optional(),
  color: z.string().optional(),
  glaze: z.string().optional(),
  grade: z.string().optional(),
  isActive: z.coerce.boolean().optional(),
})

export type ProductFilterInput = z.infer<typeof ProductFilterInputSchema>

export const PricePreviewInputSchema = z.object({
  productId: EntityIdSchema,
  customerTypeId: EntityIdSchema.optional(),
  overrideMarkupPercent: z.number().optional(),
})

export type PricePreviewInput = z.infer<typeof PricePreviewInputSchema>

export const PricePreviewOutputSchema = z.object({
  productId: EntityIdSchema,
  sku: z.string(),
  productName: z.string(),
  basePricePerSqm: z.number(),
  markupPercent: z.number(),
  customerTypeName: z.string().optional(),
  finalCustomerPricePerSqm: z.number(),
})

export type PricePreviewOutput = z.infer<typeof PricePreviewOutputSchema>

// ============================================================================
// 6. Customer-Facing Catalog Schemas
// ============================================================================

export const AvailabilityBadgeSchema = z.enum(['available', 'limited', 'out_of_stock'])
export type AvailabilityBadge = z.infer<typeof AvailabilityBadgeSchema>

export const CatalogProductSchema = z.object({
  id: EntityIdSchema,
  sku: z.string(),
  name: z.string(),
  baseName: z.string().optional().nullable(),
  fullName: z.string().optional().nullable(),
  slug: z.string(),

  productType: z.enum(['tile', 'other']).default('tile'),

  categoryId: EntityIdSchema.optional().nullable(),
  categoryName: z.string().optional(),

  brandId: EntityIdSchema.optional().nullable(),
  brandName: z.string().optional(),

  color: z.string().optional().nullable(),
  glaze: ProductGlazeSchema.nullable().optional(),
  grade: z.string().optional().nullable(),
  tags: z.array(z.string()),

  width: z.number().positive().optional().nullable(),
  height: z.number().positive().optional().nullable(),
  thicknessMm: ProductThicknessMmSchema.nullable().optional(),

  piecesPerCarton: z.number().int().positive().optional().nullable(),
  sqmPerCarton: z.number().positive().optional().nullable(),

  unit: z.enum(['bag', 'bucket', 'pack', 'piece', 'kg', 'liter', 'can', 'branch', 'box', 'roll', 'm2']).optional().nullable(),
  secondary_unit: z.enum(['meter', 'kg', 'cm', 'g', 'm']).or(z.string()).optional().nullable(),
  weight: z.number().nonnegative().optional().nullable(),
  itemsPerPack: z.number().int().positive().optional().nullable(),
  approxCoverage: z.string().optional().nullable(),

  cover: z.string().optional().nullable(),
  gallery: z.array(z.string()),
  richDescription: z.string().optional().nullable(),

  finalCustomerPricePerSqm: z.number().nonnegative(),
  availability: AvailabilityBadgeSchema,
  hideExactStock: z.boolean().optional(),
})

export type CatalogProduct = z.infer<typeof CatalogProductSchema>

// Payload-shaped product returned by catalog record endpoints. Keep this distinct
// from the older flattened CatalogProductSchema used by legacy procedures.
const CatalogRelationSchema = z.union([
  z.number().int().positive(),
  EntityIdSchema,
  z.object({ id: z.union([z.number().int().positive(), EntityIdSchema]), name: z.string(), slug: z.string().optional() }),
])
export const CatalogProductDetailSchema = z.object({
  id: z.union([z.number().int().positive(), EntityIdSchema]),
  sku: z.string().min(1),
  name: z.string().min(1),
  baseName: z.string().nullish(),
  fullName: z.string().nullish(),
  slug: z.string().min(1),
  productType: z.enum(['tile', 'other']).nullish(),
  category: CatalogRelationSchema.nullish(),
  brand: CatalogRelationSchema.nullish(),
  color: z.string().nullish(),
  glaze: ProductGlazeSchema.nullable().optional(),
  grade: z.string().nullish(),
  tags: z.array(CatalogRelationSchema).nullish(),
  dimension: z.union([z.number().int().positive(), EntityIdSchema, z.object({ id: z.number().int().positive(), name: z.string(), width: z.number(), height: z.number() })]).nullish(),
  width: z.number().nullish(),
  height: z.number().nullish(),
  thicknessMm: ProductThicknessMmSchema.nullable().optional(),
  sqmPerCarton: z.number().nullish(),
  cartonsPerPallet: z.number().int().positive().nullable().optional(),
  hasSupplySource: z.boolean().optional(),
  supplyWarehouses: z.array(SupplyWarehouseSchema).optional(),
  matchesInStockFilter: z.boolean().optional(),
  piecesPerCarton: z.number().nullish(),
  unit: z.string().nullish(),
  secondary_unit: z.string().nullish(),
  weight: z.number().nullish(),
  itemsPerPack: z.number().nullish(),
  approxCoverage: z.string().nullish(),
  cover: CatalogMediaSchema.nullish(),
  gallery: z.array(z.object({ image: CatalogMediaSchema, id: z.string().nullish() })).nullish(),
  richDescription: z.union([z.string(), z.object({ root: z.unknown() }).passthrough()]).nullish(),
  inventorySqm: z.number().nonnegative(),
  stockCartons: z.number().nonnegative(),
  availability: AvailabilityBadgeSchema,
  hideExactStock: z.boolean().optional(),
  finalCustomerPricePerSqm: z.number().nonnegative(),
})
export type CatalogProductDetail = z.infer<typeof CatalogProductDetailSchema>

/** The complete, customer-safe product shared by every catalog consumer. */
export const CatalogRecordSchema = CatalogProductDetailSchema.extend({
  createdAt: z.string(),
  familyId: z.number().int().positive().nullable().optional(),
})
export type CatalogRecord = z.infer<typeof CatalogRecordSchema>
/** Browse matches a dimension by its normalized name: `60x120` and `60×120` are the same size. */
export function normalizeDimensionName(name: string) {
  return name.replace(/x/gi, '×').trim()
}
export const CatalogBrowseInputSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().min(1).max(100).default(24),
  search: z.string().max(100).default(''),
  dimension: z.string().nullable().default(null),
  brands: z.array(z.string()).max(100).default([]),
  colors: z.array(z.string()).max(100).default([]),
  glazes: z.array(z.string()).max(100).default([]),
  grades: z.array(z.string()).max(100).default([]),
  tags: z.array(z.string()).max(100).default([]),
  category: z.string().nullable().default(null),
  inStock: z.boolean().default(false),
  supplyMode: z.boolean().default(false),
  sort: CatalogSortSchema.default('default'),
})
export type CatalogBrowseInput = z.infer<typeof CatalogBrowseInputSchema>
export const CatalogScopeOutputSchema = z.object({ scopeKey: z.string(), items: z.array(CatalogRecordSchema) })
export const CatalogBrowseOutputSchema = CatalogScopeOutputSchema.extend({ total: z.number(), hasMore: z.boolean() })
export type CatalogBrowseOutput = z.infer<typeof CatalogBrowseOutputSchema>
export const CatalogSyncCursorSchema = z.object({
  watermark: z.string().datetime(), createdAt: z.string().datetime(), id: z.number().int().positive(), scopeKey: z.string(),
})
export const CatalogFacetOutputSchema = z.object({
  scopeKey: z.string(),
  dimensions: z.array(DimensionSchema),
})

export const CatalogFilterInputSchema = z
  .object({
    page: z.coerce.number().int().min(1, 'شماره صفحه باید حداقل ۱ باشد').default(1).optional(),
    limit: z.coerce.number().int().min(1, 'تعداد در هر صفحه باید حداقل ۱ باشد').max(500, 'حداکثر ۵۰۰ قلم در هر صفحه مجاز است').default(50).optional(),
    search: z.string().trim().max(100, 'عبارت جستجو نمی‌تواند بیش از ۱۰۰ کاراکتر باشد').optional(),
    categoryId: z.union([EntityIdSchema, z.number().int().positive()]).optional(),
    brandId: z.union([EntityIdSchema, z.number().int().positive()]).optional(),
    color: z.string().trim().max(50).optional(),
    glaze: z.string().trim().max(50).optional(),
    grade: z.string().trim().max(50).optional(),
    tag: z.string().trim().max(50).optional(),
    width: z.coerce.number().positive().optional(),
    height: z.coerce.number().positive().optional(),
    availability: AvailabilityBadgeSchema.optional(),
    onlyActive: z.boolean().optional(),
  })
  .optional()

export type CatalogFilterInput = z.infer<typeof CatalogFilterInputSchema>

export const CartonCalculationInputSchema = z.object({
  productId: EntityIdSchema,
  requestedSqm: z.number().positive('متراژ درخواستی باید بزرگتر از صفر باشد'),
})

export type CartonCalculationInput = z.infer<typeof CartonCalculationInputSchema>

export const CartonCalculationOutputSchema = z.object({
  productId: EntityIdSchema,
  sqmPerCarton: z.number().positive(),
  requestedSqm: z.number().positive(),
  cartonCount: z.number().int().positive(),
  actualSqm: z.number().positive(),
  pricePerSqm: z.number().nonnegative(),
  lineTotal: z.number().nonnegative(),
})

export type CartonCalculationOutput = z.infer<typeof CartonCalculationOutputSchema>

// ============================================================================
// 7. Unified Catalog Contract
// ============================================================================

export const partsContract = {
  list: oc
    .meta(openapi({ method: 'GET', path: '/parts', summary: 'لیست قطعات خودرو', tags: ['Parts'] }))
    .input(
      z
        .object({
          brand: z.string().optional(),
          category: z.string().optional(),
          limit: z.number().min(1).max(100).default(20),
          offset: z.number().min(0).default(0),
        })
        .default({})
    )
    .output(
      z.object({
        items: z.array(PartSchema),
        total: z.number(),
        limit: z.number(),
        offset: z.number(),
      })
    ),

  getById: oc
    .meta(openapi({ method: 'GET', path: '/parts/{id}', summary: 'دریافت قطعه با شناسه', tags: ['Parts'] }))
    .input(z.object({ id: z.string() }))
    .errors({
      NOT_FOUND: {
        message: 'قطعه مورد نظر در انبار یا کاتالوگ پرشین پارت یافت نشد',
      },
    })
    .output(PartSchema),
}

export const categoryContract = {
  list: oc
    .meta(openapi({ method: 'GET', path: '/categories', summary: 'دریافت لیست دسته‌بندی‌ها' }))
    .input(z.object({ onlyActive: z.coerce.boolean().optional() }).optional())
    .output(z.array(CategorySchema)),

  getById: oc
    .meta(openapi({ method: 'GET', path: '/categories/{id}', summary: 'دریافت تکی دسته‌بندی' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(CategorySchema)
    .errors({ NOT_FOUND: { data: StandardErrorDataSchema } }),

  create: oc
    .meta(openapi({ method: 'POST', path: '/categories', summary: 'ایجاد دسته‌بندی جدید' }))
    .input(CreateCategoryInputSchema)
    .output(CategorySchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  update: oc
    .meta(openapi({ method: 'PUT', path: '/categories/{id}', summary: 'ویرایش دسته‌بندی' }))
    .input(UpdateCategoryInputSchema)
    .output(CategorySchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  toggleActive: oc
    .meta(openapi({ method: 'POST', path: '/categories/{id}/toggle-active', summary: 'فعال/غیرفعال‌سازی دسته‌بندی' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(CategorySchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
    }),
}

export const brandContract = {
  list: oc
    .meta(openapi({ method: 'GET', path: '/brands', summary: 'دریافت لیست برندها' }))
    .input(z.object({ onlyActive: z.coerce.boolean().optional() }).optional())
    .output(z.array(BrandSchema)),

  getById: oc
    .meta(openapi({ method: 'GET', path: '/brands/{id}', summary: 'دریافت تکی برند' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(BrandSchema)
    .errors({ NOT_FOUND: { data: StandardErrorDataSchema } }),

  create: oc
    .meta(openapi({ method: 'POST', path: '/brands', summary: 'ایجاد برند جدید' }))
    .input(CreateBrandInputSchema)
    .output(BrandSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  update: oc
    .meta(openapi({ method: 'PUT', path: '/brands/{id}', summary: 'ویرایش برند' }))
    .input(UpdateBrandInputSchema)
    .output(BrandSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  toggleActive: oc
    .meta(openapi({ method: 'POST', path: '/brands/{id}/toggle-active', summary: 'فعال/غیرفعال‌سازی برند' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(BrandSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
    }),
}

export const tagContract = {
  list: oc
    .meta(openapi({ method: 'GET', path: '/tags', summary: 'دریافت لیست تگ‌ها' }))
    .input(z.object({ onlyActive: z.coerce.boolean().optional() }).optional())
    .output(z.array(TagSchema)),

  getById: oc
    .meta(openapi({ method: 'GET', path: '/tags/{id}', summary: 'دریافت تکی تگ' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(TagSchema)
    .errors({ NOT_FOUND: { data: StandardErrorDataSchema } }),

  create: oc
    .meta(openapi({ method: 'POST', path: '/tags', summary: 'ایجاد تگ جدید' }))
    .input(CreateTagInputSchema)
    .output(TagSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  update: oc
    .meta(openapi({ method: 'PUT', path: '/tags/{id}', summary: 'ویرایش تگ' }))
    .input(UpdateTagInputSchema)
    .output(TagSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
    }),

  toggleActive: oc
    .meta(openapi({ method: 'POST', path: '/tags/{id}/toggle-active', summary: 'فعال/غیرفعال‌سازی تگ' }))
    .input(z.object({ id: EntityIdSchema }))
    .output(TagSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
    }),
}

export const QR_TOKEN_PATTERN = /^[A-HJKMNP-Z2-9]{8}$/
export const QrTokenSchema = z.string().max(64).trim().toUpperCase().regex(QR_TOKEN_PATTERN)

export const catalogContract = {
  syncPage: oc.input(z.object({ cursor: z.string().max(2048).optional(), limit: z.number().int().min(1).max(100).default(24) }))
    .output(CatalogScopeOutputSchema.extend({ nextCursor: z.string().nullable() })),
  browse: oc.input(CatalogBrowseInputSchema).output(CatalogBrowseOutputSchema),
  facets: oc.output(CatalogFacetOutputSchema),
  getByIds: oc.input(z.object({ ids: z.array(z.number().int().positive()).max(100) })).output(CatalogScopeOutputSchema),
  getByQrToken: oc
    .meta(openapi({ method: 'POST', path: '/catalog/qr', summary: 'شناسایی محصول با توکن QR' }))
    .input(z.object({ token: QrTokenSchema }))
    .output(CatalogRecordSchema),
  listQrTokens: oc
    .meta(openapi({ method: 'POST', path: '/catalog/qr-tokens', summary: 'فهرست توکن‌های QR مجاز برای اسکن آفلاین' }))
    .output(z.object({ tokens: z.record(QrTokenSchema, z.number().int().positive()) })),
  list: oc
    .meta(openapi({ method: 'GET', path: '/catalog', summary: 'کاتالوگ محصولات با قیمت اختصاصی مشتری جاری' }))
    .input(CatalogFilterInputSchema)
    .output(createPaginatedResponseSchema(CatalogProductSchema).or(z.object({ items: z.array(z.any()), total: z.number() })).or(z.any()))
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
    }),

  getById: oc
    .meta(openapi({ method: 'GET', path: '/catalog/{id}', summary: 'مشاهده جزییات کاتالوگ محصول توسط مشتری' }))
    .input(z.object({ id: z.union([EntityIdSchema, z.number().int().positive()]) }))
    .output(CatalogRecordSchema)
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      BAD_REQUEST: { data: StandardErrorDataSchema },
    }),

  calculateCartons: oc
    .meta(openapi({ method: 'POST', path: '/catalog/calculate-cartons', summary: 'محاسبه متراژ تحویلی و تعداد کارتن برای متراژ درخواستی' }))
    .input(
      z.object({
        productId: z.union([EntityIdSchema, z.number().int().positive()]).optional(),
        requestedSqm: z.number().optional(),
        requestedArea: z.number().optional(),
        sqmPerCarton: z.number().optional(),
        pricePerSqm: z.number().optional(),
      })
    )
    .output(
      z.object({
        cartonCount: z.number(),
        deliverableArea: z.number().optional(),
        totalPrice: z.number().optional(),
      }).or(CartonCalculationOutputSchema).or(z.any())
    )
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      BAD_REQUEST: { data: StandardErrorDataSchema },
    }),

  categories: oc
    .meta(openapi({ method: 'GET', path: '/catalog/categories', summary: 'دریافت لیست دسته‌بندی‌ها' }))
    .input(z.object({ onlyActive: z.boolean().optional() }).optional())
    .output(z.array(CategorySchema).or(z.any())),

  brands: oc
    .meta(openapi({ method: 'GET', path: '/catalog/brands', summary: 'دریافت لیست برندها' }))
    .input(z.object({ onlyActive: z.boolean().optional() }).optional())
    .output(z.array(BrandSchema).or(z.any())),

  tags: oc
    .meta(openapi({ method: 'GET', path: '/catalog/tags', summary: 'دریافت لیست تگ‌ها' }))
    .input(z.object({ onlyActive: z.boolean().optional() }).optional())
    .output(z.array(TagSchema).or(z.any())),

  dimensions: oc
    .meta(openapi({ method: 'GET', path: '/catalog/dimensions', summary: 'دریافت لیست ابعاد' }))
    .input(z.object({ onlyActive: z.boolean().optional() }).optional())
    .output(z.array(DimensionSchema)),

  deleteProduct: oc
    .meta(openapi({ method: 'DELETE', path: '/catalog/products/{id}', summary: 'حذف محصول' }))
    .input(z.object({ id: z.union([EntityIdSchema, z.number().int().positive()]) }))
    .output(z.any())
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      BAD_REQUEST: { data: StandardErrorDataSchema },
    }),

  deleteCategory: oc
    .meta(openapi({ method: 'DELETE', path: '/catalog/categories/{id}', summary: 'حذف دسته‌بندی' }))
    .input(z.object({ id: z.union([EntityIdSchema, z.number().int().positive()]) }))
    .output(z.any())
    .errors({
      UNAUTHORIZED: { data: StandardErrorDataSchema },
      FORBIDDEN: { data: StandardErrorDataSchema },
      NOT_FOUND: { data: StandardErrorDataSchema },
      CONFLICT: { data: StandardErrorDataSchema },
      BAD_REQUEST: { data: StandardErrorDataSchema },
    }),
}
