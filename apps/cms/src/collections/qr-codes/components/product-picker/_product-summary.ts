import { glazeLabel, PRODUCT_GRADE_OPTIONS } from '@persianpart/contract'
import type { Brand, Dimension, Media, Product } from '../../../../payload-types'

export type PickerProduct = Pick<
  Product,
  'id' | 'name' | 'fullName' | 'sku' | 'isActive' | 'productType' | 'color' | 'glaze' | 'grade' | 'thicknessMm' | 'inventorySqm'
> & {
  brand?: number | Pick<Brand, 'id' | 'name'> | null
  dimension?: number | Pick<Dimension, 'id' | 'name'> | null
  cover?: number | Pick<Media, 'id' | 'url' | 'alt' | 'sizes'> | null
}

export interface ProductSummary {
  id: number
  /** Base name, e.g. «تراورتن چرمی عباس آباد». */
  title: string
  /** The computed name the catalog shows; used as the accessible label. */
  fullName: string
  /** Parts the computed name appends to the base name, shown as chips. */
  chips: string[]
  brand: string | null
  sku: string | null
  stock: string | null
  thumbUrl: string | null
  isActive: boolean
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

export function toPersianDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
}

function formatNumber(value: number): string {
  return value.toLocaleString('fa-IR', { maximumFractionDigits: 2 })
}

function relationName(value: unknown): string | null {
  if (!value || typeof value !== 'object' || !('name' in value)) return null
  const name = (value as { name?: unknown }).name
  return typeof name === 'string' && name.trim() ? name.trim() : null
}

function thumbnail(cover: PickerProduct['cover']): string | null {
  if (!cover || typeof cover !== 'object') return null
  return cover.sizes?.galleryThumb?.url ?? cover.url ?? null
}

export function summarizeProduct(product: PickerProduct): ProductSummary {
  const isTile = product.productType !== 'other'
  const chips: string[] = []
  if (isTile) {
    if (product.color) chips.push(product.color)
    const glaze = glazeLabel(product.glaze)
    if (glaze) chips.push(glaze)
    const dimension = relationName(product.dimension)
    if (dimension) chips.push(dimension)
    if (typeof product.thicknessMm === 'number' && product.thicknessMm > 0) {
      chips.push(`${formatNumber(product.thicknessMm)} میلی‌متر`)
    }
  }
  const grade = PRODUCT_GRADE_OPTIONS.find((option) => option.value === product.grade)?.label
  if (grade) chips.push(grade)

  const stock =
    isTile && typeof product.inventorySqm === 'number' && Number.isFinite(product.inventorySqm)
      ? `${formatNumber(Math.floor(product.inventorySqm))} متر`
      : null

  const title = product.name?.trim() || product.fullName?.trim() || `محصول ${product.id}`
  return {
    id: product.id,
    title,
    fullName: product.fullName?.trim() || title,
    chips,
    brand: relationName(product.brand),
    sku: product.sku?.trim() || null,
    stock,
    thumbUrl: thumbnail(product.cover),
    isActive: product.isActive !== false,
  }
}

/**
 * REST query for the picker. Computed names store Persian digits («۱۲۰×۶۰»),
 * so a query typed with Latin digits also searches its Persian-digit form.
 */
export function productSearchParams(query: string, limit = 20): URLSearchParams {
  const params = new URLSearchParams({ depth: '1', limit: String(limit) })
  for (const field of ['name', 'fullName', 'sku', 'isActive', 'productType', 'color', 'glaze', 'grade', 'thicknessMm', 'inventorySqm', 'brand', 'dimension', 'cover']) {
    params.set(`select[${field}]`, 'true')
  }
  params.set('populate[brands][name]', 'true')
  params.set('populate[dimensions][name]', 'true')
  params.set('populate[media][url]', 'true')
  params.set('populate[media][alt]', 'true')
  params.set('populate[media][sizes]', 'true')

  const trimmed = query.trim()
  if (!trimmed) {
    params.set('sort', '-updatedAt')
    return params
  }
  params.set('sort', 'fullName')
  const variants = Array.from(new Set([trimmed, toPersianDigits(trimmed)]))
  let index = 0
  for (const variant of variants) {
    params.set(`where[or][${index++}][fullName][like]`, variant)
  }
  params.set(`where[or][${index}][sku][like]`, trimmed)
  return params
}
