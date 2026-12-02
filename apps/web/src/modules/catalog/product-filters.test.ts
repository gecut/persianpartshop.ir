import { describe, expect, test } from 'bun:test'
import {
  countActiveProductFilters,
  productFilterParsers,
  type ActiveProductFiltersInput,
} from '@/modules/catalog/product-filters'

const baseFilters = (
  overrides: Partial<ActiveProductFiltersInput> = {},
): ActiveProductFiltersInput => ({
  searchQuery: '',
  selectedDimension: null,
  selectedBrands: [],
  selectedColors: [],
  selectedGlazes: [],
  selectedGrades: [],
  selectedTags: [],
  selectedCategory: null,
  onlyInStock: false,
  sortBy: 'default',
  ...overrides,
})

describe('productFilterParsers', () => {
  test('glazes parser defaults to [] and parses/serializes comma-separated values', () => {
    expect(productFilterParsers.glazes.defaultValue).toEqual([])
    expect(productFilterParsers.glazes.parse('matte,nano_polish')).toEqual([
      'matte',
      'nano_polish',
    ])
    expect(productFilterParsers.glazes.parse('')).toEqual([])
    expect(productFilterParsers.glazes.serialize(['matte', 'polish'])).toBe(
      'matte,polish',
    )
  })
})

describe('countActiveProductFilters', () => {
  test('returns 0 when no filters are active', () => {
    expect(countActiveProductFilters(baseFilters())).toBe(0)
  })

  test('includes selectedGlazes count alongside other active filters', () => {
    expect(
      countActiveProductFilters(
        baseFilters({
          selectedGlazes: ['matte', 'nano_polish'],
          selectedGrades: ['درجه ۱'],
          onlyInStock: true,
        }),
      ),
    ).toBe(4)
  })

  test('ignores onlyInStock when supplyMode is true while keeping selectedGlazes', () => {
    expect(
      countActiveProductFilters(
        baseFilters({
          selectedGlazes: ['polish'],
          onlyInStock: true,
        }),
        true,
      ),
    ).toBe(1)
  })
})
