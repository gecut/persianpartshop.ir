import {
  glazeLabel,
  normalizeProductColor,
  PRODUCT_COLOR_OPTIONS,
  PRODUCT_GLAZE_OPTIONS,
  PRODUCT_GRADE_OPTIONS,
} from '@persianpart/contract'
import { normalizeCatalogSearch } from '@persianpart/contract/public-catalog'

// Persian digits and currency formatting utilities

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

/**
 * Converts English digits in a string or number to Persian digits
 */
export function toPersianDigits(value: string | number): string {
  if (value === null || value === undefined) return ''
  return value
    .toString()
    .replace(/[0-9]/g, (char) => PERSIAN_DIGITS[parseInt(char, 10)] ?? char)
}

/**
 * Formats a number with comma thousand separators
 */
function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}
/**
 * Formats a price in Toman with Persian digits and separator
 */
export function formatToman(value: number): string {
  return `${toPersianDigits(formatNumber(value))}`
}

/**
 * Formats square meter value (e.g. 35.2 -> ۳۵.۲)
 */
export function formatSquareMeters(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return toPersianDigits(rounded.toFixed(rounded % 1 === 0 ? 0 : 2))
}

export function formatUnit(rawUnit?: string | null): string {
  if (!rawUnit) return 'عدد'
  const mapping: Record<string, string> = {
    bag: 'کیسه',
    bucket: 'سطل',
    pack: 'بسته',
    can: 'قوطی',
    branch: 'شاخه',
    piece: 'عدد',
    box: 'کارتن',
    roll: 'رول',
    kg: 'کیلوگرم',
    liter: 'لیتر',
    m2: 'مترمربع',
    meter: 'متر',
    m: 'متر',
    cm: 'سانتی‌متر',
    'سانتی متر': 'سانتی‌متر',
    // prettier-ignore
    "سانتی‌متر": "سانتی‌متر",
    g: 'گرم',
    gram: 'گرم',
    گرم: 'گرم',
    کیلوگرم: 'کیلوگرم',
    متر: 'متر',
  }
  return mapping[rawUnit] || rawUnit
}

export function formatGrade(value: string | null | undefined) {
  return (
    PRODUCT_GRADE_OPTIONS.find((option) => option.value === value)?.label ??
    value ??
    ''
  )
}

export function formatProductName(product: {
  name: string
  fullName?: string | null
}): string {
  const fullName = product.fullName?.trim()
  return fullName && fullName.length > 0 ? fullName : product.name
}

export function formatGlaze(value: string | null | undefined): string {
  const trimmed = value?.trim()
  if (!trimmed) return ''
  return glazeLabel(trimmed) || trimmed
}

export function formatColor(value: string | null | undefined): string {
  const normalized = normalizeProductColor(value)
  if (!normalized) return ''
  return (
    PRODUCT_COLOR_OPTIONS.find((option) => option.value === normalized)
      ?.label ?? normalized
  )
}

export function formatThicknessMm(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return ''
  const rounded = Math.round(value * 100) / 100
  return `${toPersianDigits(rounded)} میلی\u200Cمتر`
}

export function sortGlazeValues(values: readonly string[]): string[] {
  const rank = (glaze: string) => {
    const index = PRODUCT_GLAZE_OPTIONS.findIndex(
      (option) => option.value === glaze,
    )
    return index < 0 ? Number.POSITIVE_INFINITY : index
  }
  return [...values].sort(
    (a, b) => rank(a) - rank(b) || formatGlaze(a).localeCompare(formatGlaze(b), 'fa'),
  )
}

function normalizeDimensionText(value: string): string {
  return normalizeCatalogSearch(value).replace(/\s*[x×*✕✖]\s*/gi, '×')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function hasDimensionInName(
  title: string,
  dimensionName?: string | null,
  width?: number | null,
  height?: number | null,
): boolean {
  const normalizedTitle = normalizeDimensionText(title)
  if (!normalizedTitle) return false

  const candidates = new Set<string>()
  if (dimensionName?.trim()) {
    candidates.add(normalizeDimensionText(dimensionName))
  }
  if (
    width != null &&
    height != null &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    candidates.add(normalizeDimensionText(`${width}×${height}`))
    candidates.add(normalizeDimensionText(`${height}×${width}`))
  }

  for (const candidate of candidates) {
    if (!candidate) continue
    const pattern = new RegExp(`(^|\\D)${escapeRegExp(candidate)}(\\D|$)`)
    if (pattern.test(normalizedTitle)) return true
  }
  return false
}

export function hasColorInName(
  title: string,
  color?: string | null,
): boolean {
  const normalizedColor = normalizeCatalogSearch(formatColor(color))
  if (!normalizedColor) return false
  const normalizedTitle = normalizeCatalogSearch(title)
  if (!normalizedTitle) return false
  return normalizedTitle.includes(normalizedColor)
}
