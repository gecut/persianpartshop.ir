import {
  PRODUCT_COLOR_VALUES,
  PRODUCT_GLAZE_OPTIONS,
  PRODUCT_GLAZE_VALUES,
  computeProductFullName,
  normalizeProductColor,
  type ProductColor,
  type ProductGlaze,
} from '@persianpart/contract'
import { roundToTwoDecimals } from '../collections/products/_inventory-math'

export interface ExistingProductBackfillRow {
  id: number | string
  name: string
  productType?: string | null
  product_type?: string | null
  color?: string | null
  glaze?: string | null
  thicknessMm?: number | string | null
  thickness_mm?: number | string | null
  dimensionName?: string | null
  dimension_name?: string | null
}

export interface NormalizedProductBackfillRow {
  id: number | string
  productType: 'tile' | 'other'
  name: string
  color: ProductColor | null
  glaze: ProductGlaze | null
  thicknessMm: number | null
  fullName: string
}

export interface InvalidProductColorIssue {
  id: number | string
  rawColor: string
  normalizedColor: string
}

const PRODUCT_COLOR_SET = new Set<string>(PRODUCT_COLOR_VALUES)
const PRODUCT_GLAZE_SET = new Set<string>(PRODUCT_GLAZE_VALUES)

/** Legacy suffixes: «ترانس» is the factory word for پولیش, so it maps onto the polish glazes. */
const LEGACY_GLAZE_ALIASES: ReadonlyArray<{ value: ProductGlaze; label: string }> = [
  { value: 'polish_punch', label: 'ترانس پانچ' },
  { value: 'polish', label: 'ترانس' },
]

const GLAZE_MATCHERS: ReadonlyArray<{ value: ProductGlaze; label: string; suffixRegex: RegExp }> =
  [...PRODUCT_GLAZE_OPTIONS, ...LEGACY_GLAZE_ALIASES]
    .sort((a, b) => b.label.length - a.label.length)
    .map((option) => ({
      value: option.value,
      label: option.label,
      suffixRegex: buildPersianPhraseSuffixRegex(option.label),
    }))

const PARENTHESIZED_THICKNESS_RE =
  /\(\s*([0-9۰-۹٠-٩]+(?:[.,٫][0-9۰-۹٠-٩]+)?)\s*(?:میلی[\u200c\s]?متر|میلیمتر|میل|mm)\s*\)/giu

const TRAILING_THICKNESS_RE =
  /(?:^|\s)([0-9۰-۹٠-٩]+(?:[.,٫][0-9۰-۹٠-٩]+)?)\s*(?:میلی[\u200c\s]?متر|میلیمتر|میل|mm)\s*$/iu

const TRAILING_DIMENSION_RE =
  /(?:^|\s)(\(?[0-9۰-۹٠-٩]+(?:[.٫][0-9۰-۹٠-٩]+)?\s*[x×✕✖*]\s*[0-9۰-۹٠-٩]+(?:[.٫][0-9۰-۹٠-٩]+)?\)?)$/iu

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildPersianPhraseSuffixRegex(phrase: string): RegExp {
  const normalized = phrase
    .normalize('NFC')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .trim()

  const tokens = normalized
    .split(/[\s\u200c]+/)
    .filter(Boolean)
    .map((token) =>
      escapeRegExp(token)
        .replace(/ی/g, '[یي]')
        .replace(/ک/g, '[کك]'),
    )

  return new RegExp(`(?:^|\\s)(${tokens.join('[\\s\\u200c]+')})$`)
}

function toLatinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
}

function dimensionSuffix(name: string, dimensionName: string | null): RegExpExecArray | null {
  if (!dimensionName) return null
  const suffix = TRAILING_DIMENSION_RE.exec(name)
  const token = suffix?.[1]
  if (!token || token.startsWith('(') !== token.endsWith(')')) return null

  const normalize = (value: string) => toLatinDigits(value).replace(/[x×✕✖*]/gi, 'x').replace(/\s/g, '')
  const dimension = normalize(dimensionName)
  const pair = normalize(token.replace(/[()]/g, ''))
  const [width, height] = pair.split('x')
  return dimension === pair || dimension === `${height}x${width}` ? suffix : null
}

function parseValidThicknessNumber(rawValue: number | string): number | null {
  const normalized =
    typeof rawValue === 'string'
      ? toLatinDigits(rawValue).replace(/,/g, '.').trim()
      : rawValue
  if (typeof normalized === 'string' && normalized === '') return null
  const num = Number(normalized)
  if (!Number.isFinite(num) || num <= 0 || num > 200) return null
  if (Math.abs(num * 100 - Math.round(num * 100)) > 1e-7) return null
  return roundToTwoDecimals(num)
}

function extractAndStripThickness(name: string): { name: string; thicknessMm: number | null } {
  for (const match of name.matchAll(PARENTHESIZED_THICKNESS_RE)) {
    const rawNum = match[1]
    const matchIndex = match.index
    if (rawNum === undefined || matchIndex === undefined) continue
    const parsed = parseValidThicknessNumber(rawNum)
    if (parsed === null) continue
    const candidate = `${name.slice(0, matchIndex)} ${name.slice(matchIndex + match[0].length)}`
      .replace(/\s+/g, ' ')
      .trim()
    if (candidate.length === 0) {
      return { name, thicknessMm: null }
    }
    return { name: candidate, thicknessMm: parsed }
  }

  const trailingMatch = TRAILING_THICKNESS_RE.exec(name)
  if (trailingMatch && trailingMatch[1] !== undefined) {
    const parsed = parseValidThicknessNumber(trailingMatch[1])
    if (parsed !== null) {
      const candidate = name.slice(0, trailingMatch.index).replace(/\s+/g, ' ').trim()
      if (candidate.length > 0) {
        return { name: candidate, thicknessMm: parsed }
      }
    }
  }

  return { name, thicknessMm: null }
}

function resolveProductType(row: Pick<ExistingProductBackfillRow, 'productType' | 'product_type'>): 'tile' | 'other' {
  const rawType = row.productType !== undefined ? row.productType : row.product_type
  return rawType === 'other' ? 'other' : 'tile'
}

export function isValidProductColor(value: string): value is ProductColor {
  return PRODUCT_COLOR_SET.has(value)
}

export function isValidProductGlaze(value: string): value is ProductGlaze {
  return PRODUCT_GLAZE_SET.has(value)
}

export function findInvalidNormalizedColors(
  rows: readonly Pick<ExistingProductBackfillRow, 'id' | 'productType' | 'product_type' | 'color'>[],
): InvalidProductColorIssue[] {
  const issues: InvalidProductColorIssue[] = []
  for (const row of rows) {
    if (resolveProductType(row) === 'other') continue
    if (row.color == null) continue
    const normalized = normalizeProductColor(row.color)
    if (normalized !== null && !isValidProductColor(normalized)) {
      issues.push({
        id: row.id,
        rawColor: row.color,
        normalizedColor: normalized,
      })
    }
  }
  return issues
}

export function assertValidNormalizedColors(
  rows: readonly Pick<ExistingProductBackfillRow, 'id' | 'productType' | 'product_type' | 'color'>[],
): void {
  const issues = findInvalidNormalizedColors(rows)
  if (issues.length === 0) return
  const summary = issues
    .map((issue) => `#${String(issue.id)}: "${issue.rawColor}" -> "${issue.normalizedColor}"`)
    .join('; ')
  throw new Error(`Invalid product color values outside PRODUCT_COLOR_VALUES: ${summary}`)
}

function resolveExistingThicknessMm(row: ExistingProductBackfillRow): number | null {
  const rawThickness = row.thicknessMm !== undefined ? row.thicknessMm : row.thickness_mm
  if (rawThickness == null) return null
  if (typeof rawThickness === 'string' && rawThickness.trim() === '') return null
  if (typeof rawThickness !== 'number' && typeof rawThickness !== 'string') {
    throw new Error(`Invalid thicknessMm for product #${String(row.id)}: ${String(rawThickness)}`)
  }
  const parsed = parseValidThicknessNumber(rawThickness)
  if (parsed === null) {
    throw new Error(`Invalid thicknessMm for product #${String(row.id)}: ${String(rawThickness)}`)
  }
  return parsed
}

function resolveExistingGlaze(row: ExistingProductBackfillRow): ProductGlaze | null {
  if (row.glaze == null) return null
  if (typeof row.glaze !== 'string') {
    throw new Error(`Invalid glaze for product #${String(row.id)}: ${String(row.glaze)}`)
  }
  const trimmed = row.glaze.trim()
  if (trimmed === '') return null
  if (!isValidProductGlaze(trimmed)) {
    throw new Error(`Invalid glaze for product #${String(row.id)}: "${trimmed}"`)
  }
  return trimmed
}

function resolveNormalizedTileColor(row: ExistingProductBackfillRow): ProductColor | null {
  if (row.color == null) return null
  if (typeof row.color !== 'string') {
    throw new Error(`Invalid color for product #${String(row.id)}: ${String(row.color)}`)
  }
  const normalized = normalizeProductColor(row.color)
  if (normalized === null) return null
  if (!isValidProductColor(normalized)) {
    throw new Error(
      `Invalid color for product #${String(row.id)}: "${row.color}" (normalized: "${normalized}")`,
    )
  }
  return normalized
}

export function normalizeExistingProductRow(row: ExistingProductBackfillRow): NormalizedProductBackfillRow {
  if (typeof row.name !== 'string') {
    throw new Error(`Invalid name for product #${String(row.id)}: expected string`)
  }

  const productType = resolveProductType(row)

  if (productType === 'other') {
    const name = row.name.trim()
    return {
      id: row.id,
      productType: 'other',
      name,
      color: null,
      glaze: null,
      thicknessMm: null,
      fullName: computeProductFullName({
        productType: 'other',
        name,
      }),
    }
  }

  const color = resolveNormalizedTileColor(row)
  let glaze = resolveExistingGlaze(row)
  let thicknessMm = resolveExistingThicknessMm(row)
  const rawDimensionName =
    row.dimensionName !== undefined ? row.dimensionName : row.dimension_name
  const dimensionName =
    typeof rawDimensionName === 'string' && rawDimensionName.trim().length > 0
      ? rawDimensionName
      : null

  let name = row.name.normalize('NFC').replace(/\s+/g, ' ').trim()
  const colorSuffix = color === null ? null : buildPersianPhraseSuffixRegex(color)

  // A suffix can expose another suffix. Each successful pass shortens the name.
  let previousName: string
  do {
    previousName = name
    const dimension = dimensionSuffix(name, dimensionName)
    if (dimension && dimension.index > 0) name = name.slice(0, dimension.index).trimEnd()

    if (thicknessMm === null) {
      const extracted = extractAndStripThickness(name)
      name = extracted.name
      thicknessMm = extracted.thicknessMm
    }

    for (const matcher of GLAZE_MATCHERS) {
      const match = matcher.suffixRegex.exec(name)
      if (!match) continue
      if (match.index > 0 && (glaze === null || glaze === matcher.value)) {
        glaze = matcher.value
        name = name.slice(0, match.index).trimEnd()
      }
      break
    }

    const colorMatch = colorSuffix?.exec(name)
    if (colorMatch && colorMatch.index > 0) name = name.slice(0, colorMatch.index).trimEnd()
  } while (name !== previousName)

  const fullName = computeProductFullName({
    productType: 'tile',
    name,
    color,
    glaze,
    dimensionName: dimensionSuffix(name, dimensionName) ? null : dimensionName,
  })

  return {
    id: row.id,
    productType: 'tile',
    name,
    color,
    glaze,
    thicknessMm,
    fullName,
  }
}
