import { describe, expect, test } from 'bun:test'
import { PRODUCT_GLAZE_OPTIONS } from '@persianpart/contract'
import type { Product } from '@/modules/catalog/product-types'
import {
  buildProductSpecEntries,
  formatThicknessMm,
  formatTileColor,
} from '@/modules/products/product-bottom-sheet/_product-spec-items'

const baseProduct = (overrides: Partial<Product> = {}): Product => ({
  id: '1',
  slug: 'tile-1',
  name: 'کلکته سفید پولیش ۶۰×۱۲۰',
  sku: 'PP-1',
  productType: 'tile',
  dimensions: { width: 60, height: 120 },
  dimension: '60×120',
  brand: 'پرشین پارت',
  color: 'سفید',
  glaze: 'polish',
  grade: 'درجه ۱',
  category: 'کاشی',
  finalCustomerPricePerSqm: 500000,
  pricePerM2: 500000,
  sqmPerCarton: 1.44,
  supplyWarehouses: [],
  areaPerCarton: 1.44,
  piecesPerCarton: 2,
  tilesPerCarton: 2,
  cartonWeightKg: 28,
  thicknessMm: 10.5,
  inventorySqm: 100,
  stockCartons: 69,
  inStock: true,
  stockStatus: 'in_stock',
  applications: [],
  tags: [],
  images: [],
  gallery: [],
  ...overrides,
})

describe('formatThicknessMm & formatTileColor', () => {
  test('formats positive thickness with Persian digits and ZWNJ میلی‌متر', () => {
    expect(formatThicknessMm(10)).toBe('۱۰ میلی\u200Cمتر')
    expect(formatThicknessMm(9.5)).toBe('۹.۵ میلی\u200Cمتر')
    expect(formatThicknessMm(0)).toBe('')
    expect(formatThicknessMm(-2)).toBe('')
    expect(formatThicknessMm(null)).toBe('')
  })

  test('normalizes product color and omits blank or legacy استاندارد placeholder', () => {
    expect(formatTileColor('قهوه‌ای تیره')).toBe('قهوه ای تیره')
    expect(formatTileColor('سفيد')).toBe('سفید')
    expect(formatTileColor('استاندارد')).toBe('')
    expect(formatTileColor('')).toBe('')
    expect(formatTileColor(null)).toBe('')
  })
})

describe('buildProductSpecEntries', () => {
  test('includes thicknessMm, glaze, and color for tile products (explicit or omitted productType)', () => {
    const entries = buildProductSpecEntries(
      baseProduct({
        productType: undefined,
        thicknessMm: 12,
        glaze: 'matte_punch_porcelain',
        color: 'قهوه‌ای تیره',
      }),
    )

    expect(entries.find((entry) => entry.key === 'thicknessMm')).toEqual({
      key: 'thicknessMm',
      label: 'ضخامت',
      textValue: '۱۲ میلی\u200Cمتر',
    })
    expect(entries.find((entry) => entry.key === 'glaze')).toEqual({
      key: 'glaze',
      label: 'نوع لعاب',
      textValue: 'مات پانچ پرسلان',
    })
    expect(entries.find((entry) => entry.key === 'color')).toEqual({
      key: 'color',
      label: 'رنگ',
      textValue: 'قهوه ای تیره',
    })
  })

  test('resolves all 12 contract glaze labels', () => {
    for (const option of PRODUCT_GLAZE_OPTIONS) {
      const entries = buildProductSpecEntries(
        baseProduct({ glaze: option.value }),
      )
      expect(entries.find((entry) => entry.key === 'glaze')?.textValue).toBe(
        option.label,
      )
    }
  })

  test('omits missing thicknessMm, glaze, and legacy استاندارد color on tile products', () => {
    const entries = buildProductSpecEntries(
      baseProduct({
        thicknessMm: null,
        glaze: null,
        color: 'استاندارد',
      }),
    )

    expect(entries.some((entry) => entry.key === 'thicknessMm')).toBe(false)
    expect(entries.some((entry) => entry.key === 'glaze')).toBe(false)
    expect(entries.some((entry) => entry.key === 'color')).toBe(false)
  })

  test('omits all tile-only fields cleanly for other products', () => {
    const entries = buildProductSpecEntries(
      baseProduct({
        productType: 'other',
        unit: 'bag',
        weight: 20,
        secondaryUnit: 'kg',
        thicknessMm: 10,
        glaze: 'matte',
        color: 'سفید',
      }),
    )

    const keys = entries.map((entry) => entry.key)
    expect(keys).not.toContain('thicknessMm')
    expect(keys).not.toContain('glaze')
    expect(keys).not.toContain('color')
    expect(keys).not.toContain('dimensions')
    expect(keys).not.toContain('sqmPerCarton')
    expect(keys).not.toContain('piecesPerCarton')
    expect(keys).toContain('unit')
    expect(keys).toContain('weight')
  })
})
