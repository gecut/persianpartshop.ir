import { z } from 'zod'

/**
 * Catalog ordering shared by Web, Catalog and the CMS SQL builders.
 * Kept free of oRPC so the lightweight `public-catalog` entry can import it.
 */

export const PRODUCT_GRADE_OPTIONS = [
  { value: 'grade_1', label: 'درجه ۱' },
  { value: 'grade_2', label: 'درجه ۲' },
  { value: 'grade_3', label: 'درجه ۳' },
  { value: 'grade_4', label: 'درجه ۴' },
  { value: 'cg3', label: 'CG3' },
  { value: 'grade_c', label: 'گرید C' },
  { value: 'grade_d', label: 'گرید D' },
] as const

/** Position in `PRODUCT_GRADE_OPTIONS`; unknown or missing grades sort last. */
export function gradeRank(grade: string | null | undefined): number {
  const index = PRODUCT_GRADE_OPTIONS.findIndex((option) => option.value === grade)
  return index < 0 ? Infinity : index
}

export const CATALOG_SORT_VALUES = [
  'default',
  'expensive',
  'cheapest',
  'most_stock',
  'least_stock',
  'newest',
  'oldest',
] as const
export const CatalogSortSchema = z.enum(CATALOG_SORT_VALUES)
export type CatalogSort = z.infer<typeof CatalogSortSchema>

/** Sorts offered in the filter drawer, in menu order. `newest`/`oldest` stay valid but unlisted. */
export const CATALOG_SORT_OPTIONS = [
  { value: 'default', label: 'پیش‌فرض', hint: 'الفبایی، سپس درجه کیفی' },
  { value: 'expensive', label: 'گران‌ترین', hint: 'بیشترین قیمت هر متر مربع' },
  { value: 'cheapest', label: 'ارزان‌ترین', hint: 'کمترین قیمت هر متر مربع' },
  { value: 'most_stock', label: 'بیشترین موجودی', hint: 'کالاهای پرموجودی اول' },
  { value: 'least_stock', label: 'کمترین موجودی', hint: 'کالاهای کم‌موجودی اول' },
] as const satisfies readonly { value: CatalogSort; label: string; hint: string }[]
export type CatalogMenuSort = (typeof CATALOG_SORT_OPTIONS)[number]['value']

export interface CatalogSortVisibility {
  showPrice: boolean
  showStock: boolean
}

const isPriceSort = (sort: CatalogSort) => sort === 'cheapest' || sort === 'expensive'
const isStockSort = (sort: CatalogSort) => sort === 'most_stock' || sort === 'least_stock'
const isHidden = (sort: CatalogSort, { showPrice, showStock }: CatalogSortVisibility) =>
  (!showPrice && isPriceSort(sort)) || (!showStock && isStockSort(sort))

export function visibleCatalogSorts(visibility: CatalogSortVisibility) {
  return CATALOG_SORT_OPTIONS.filter((option) => !isHidden(option.value, visibility))
}

/** The sort actually applied: a price or stock sort the viewer may not see becomes `default`. */
export function effectiveCatalogSort(sort: CatalogSort, visibility: CatalogSortVisibility): CatalogSort {
  return isHidden(sort, visibility) ? 'default' : sort
}

export interface DefaultOrderKey {
  id: string | number
  baseName: string
  grade: string | null | undefined
  fullName: string | null | undefined
}

/** Default catalog order: base name, grade rank, full name, then id. */
export function compareCatalogDefault(a: DefaultOrderKey, b: DefaultOrderKey): number {
  const rankA = gradeRank(a.grade)
  const rankB = gradeRank(b.grade)
  return (
    a.baseName.localeCompare(b.baseName, 'fa') ||
    (rankA === rankB ? 0 : rankA - rankB) ||
    (a.fullName ?? '').localeCompare(b.fullName ?? '', 'fa') ||
    Number(a.id) - Number(b.id) ||
    String(a.id).localeCompare(String(b.id))
  )
}

/** Same rule as the Web `inStock` filter: tiles need at least one carton. */
export function isSellableStock(product: {
  productType?: string | null
  inventorySqm: number
  sqmPerCarton?: number | null
}): boolean {
  return (
    product.inventorySqm > 0 &&
    (product.productType === 'other' || product.inventorySqm >= (product.sqmPerCarton ?? 0))
  )
}
