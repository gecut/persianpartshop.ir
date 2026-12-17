import {
  parseAsString,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsStringLiteral,
} from 'nuqs'
import { CATALOG_SORT_VALUES } from '@persianpart/contract'

export const SORT_OPTIONS = CATALOG_SORT_VALUES

export type SortOption = (typeof SORT_OPTIONS)[number]

/**
 * URL query parameter parsers exclusively for Product search & filtering.
 * nuqs is restricted strictly to URL filter synchronization.
 */
export const productFilterParsers = {
  q: parseAsString.withDefault(''),
  dimension: parseAsString,
  brands: parseAsArrayOf(parseAsString, ',').withDefault([]),
  colors: parseAsArrayOf(parseAsString, ',').withDefault([]),
  glazes: parseAsArrayOf(parseAsString, ',').withDefault([]),
  grades: parseAsArrayOf(parseAsString, ',').withDefault([]),
  tags: parseAsArrayOf(parseAsString, ',').withDefault([]),
  category: parseAsString,
  inStock: parseAsBoolean.withDefault(false),
  sort: parseAsStringLiteral(SORT_OPTIONS).withDefault('default'),
}

export interface ActiveProductFiltersInput {
  searchQuery: string
  selectedDimension: string | null
  selectedBrands: string[]
  selectedColors: string[]
  selectedGlazes: string[]
  selectedGrades: string[]
  selectedTags: string[]
  selectedCategory: string | null
  onlyInStock: boolean
  sortBy: SortOption
}

export function countActiveProductFilters(
  filters: ActiveProductFiltersInput,
  supplyMode = false,
): number {
  let count = 0
  if (filters.searchQuery) count++
  if (filters.selectedDimension) count++
  count += filters.selectedBrands.length
  count += filters.selectedColors.length
  count += filters.selectedGlazes.length
  count += filters.selectedGrades.length
  count += filters.selectedTags.length
  if (filters.selectedCategory) count++
  if (!supplyMode && filters.onlyInStock) count++
  if (filters.sortBy !== 'default') count++
  return count
}
