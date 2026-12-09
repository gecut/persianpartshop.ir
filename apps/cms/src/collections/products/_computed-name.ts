import type { PayloadRequest } from 'payload'
import { computeProductFullName, normalizeProductColor } from '@persianpart/contract'
import { fieldError } from '../../lib/validation'
import { roundToTwoDecimals } from './_inventory-math'

const DIMENSION_NAME_CACHE_KEY = 'productDimensionNameById'

export interface ProductNameFields {
  productType?: unknown
  name?: unknown
  color?: unknown
  glaze?: unknown
  dimension?: unknown
  thicknessMm?: unknown
}

export function mergeProductFields<T extends Record<string, unknown>>(
  originalDoc: Record<string, unknown> | null | undefined,
  data: T | null | undefined,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...(originalDoc ?? {}) }
  if (!data) return merged
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      merged[key] = value
    }
  }
  return merged
}

export function normalizeProductType(value: unknown): 'tile' | 'other' {
  return value === 'other' ? 'other' : 'tile'
}

export function normalizeColorField(value: unknown): string | null {
  if (value == null) return null
  if (typeof value !== 'string') {
    fieldError('color', 'رنگ انتخاب‌شده معتبر نیست.')
  }
  return normalizeProductColor(value)
}

export function normalizeGlazeField(value: unknown): string | null {
  if (value == null) return null
  if (typeof value !== 'string') {
    fieldError('glaze', 'نوع لعاب انتخاب‌شده معتبر نیست.')
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function normalizeThicknessMm(value: unknown): number | null {
  if (value == null) return null
  if (typeof value === 'string' && value.trim() === '') return null
  if (typeof value !== 'number' && typeof value !== 'string') {
    fieldError('thicknessMm', 'ضخامت باید عددی مثبت و حداکثر ۲۰۰ میلی‌متر باشد.')
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0 || num > 200) {
    fieldError('thicknessMm', 'ضخامت باید عددی مثبت و حداکثر ۲۰۰ میلی‌متر باشد.')
  }
  if (Math.abs(num * 100 - Math.round(num * 100)) > 1e-7) {
    fieldError('thicknessMm', 'ضخامت می‌تواند حداکثر دو رقم اعشار داشته باشد.')
  }
  return roundToTwoDecimals(num)
}

export function computeProductFullNameFromDoc(
  doc: ProductNameFields,
  dimensionName?: string | null,
): string {
  const productType = normalizeProductType(doc.productType)
  const name = typeof doc.name === 'string' ? doc.name : ''
  const color = typeof doc.color === 'string' ? doc.color : null
  const glaze = typeof doc.glaze === 'string' ? doc.glaze : null
  const resolvedDimensionName =
    dimensionName !== undefined
      ? dimensionName
      : doc.dimension &&
          typeof doc.dimension === 'object' &&
          'name' in doc.dimension &&
          typeof doc.dimension.name === 'string'
        ? doc.dimension.name
        : null

  const rawThickness = typeof doc.thicknessMm === 'string' ? Number(doc.thicknessMm) : doc.thicknessMm
  const thicknessMm =
    typeof rawThickness === 'number' && Number.isFinite(rawThickness) && rawThickness > 0 ? rawThickness : null

  return computeProductFullName({
    productType,
    name,
    color,
    glaze,
    dimensionName: resolvedDimensionName,
    thicknessMm,
  })
}

function getDimensionCache(
  req: Partial<PayloadRequest> | undefined,
): Record<number, string | null> | undefined {
  const ctx = req?.context
  if (!ctx || typeof ctx !== 'object') return undefined
  const cache = (ctx as Record<string, unknown>)[DIMENSION_NAME_CACHE_KEY]
  if (!cache || typeof cache !== 'object') return undefined
  return cache as Record<number, string | null>
}

export function getCachedDimensionName(
  req: Partial<PayloadRequest> | undefined,
  dimensionId: number,
): string | null | undefined {
  const cache = getDimensionCache(req)
  if (!cache || !(dimensionId in cache)) return undefined
  return cache[dimensionId]
}

export function setCachedDimensionName(
  req: Partial<PayloadRequest> | undefined,
  dimensionId: number,
  dimensionName: string | null,
): void {
  if (!req || typeof req !== 'object') return
  if (!req.context || typeof req.context !== 'object') {
    req.context = {}
  }
  const ctx = req.context as Record<string, unknown>
  let cache = ctx[DIMENSION_NAME_CACHE_KEY]
  if (!cache || typeof cache !== 'object') {
    cache = {}
    ctx[DIMENSION_NAME_CACHE_KEY] = cache
  }
  ;(cache as Record<number, string | null>)[dimensionId] = dimensionName
}
