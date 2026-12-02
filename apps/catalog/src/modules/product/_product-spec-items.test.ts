import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  PublicCatalogProductSchema,
  type PublicCatalogProduct,
} from '@persianpart/contract/public-catalog'
import { buildProductSpecEntries } from './_product-spec-items'

function makeProduct(
  overrides: Partial<PublicCatalogProduct> = {},
): PublicCatalogProduct {
  return PublicCatalogProductSchema.parse({
    id: '10',
    name: 'کلکته سفید پولیش ۶۰×۱۲۰',
    sku: 'SKU-10',
    productType: 'tile',
    category: { id: 1, name: 'سرامیک' },
    brand: { id: 2, name: 'مرجان' },
    dimension: { id: 3, name: '60×120' },
    color: 'سفید',
    glaze: 'polish',
    grade: 'grade_1',
    tags: [],
    width: 60,
    height: 120,
    thicknessMm: 9.5,
    unit: 'm2',
    sqmPerCarton: 1.44,
    piecesPerCarton: 2,
    weight: null,
    secondaryUnit: null,
    itemsPerPack: null,
    approxCoverage: null,
    description: '',
    photos: [],
    price: { mode: 'hidden' },
    stock: { mode: 'hidden' },
    updatedAt: '2026-11-30T00:00:00Z',
    ...overrides,
  })
}

test('tile products include thicknessMm, glaze Persian label, and normalized color', () => {
  const entries = buildProductSpecEntries(
    makeProduct({
      color: 'قهوه‌ای تیره',
      glaze: 'matte_punch_porcelain',
      thicknessMm: 12,
    }),
  )

  assert.deepEqual(
    entries.map((entry) => [entry.key, entry.label, entry.textValue]),
    [
      ['dimensions', 'ابعاد', '۱۲۰ × ۶۰'],
      ['thicknessMm', 'ضخامت', '۱۲ میلی\u200Cمتر'],
      ['glaze', 'نوع لعاب', 'مات پانچ پرسلان'],
      ['color', 'رنگ', 'قهوه ای تیره'],
      ['sqmPerCarton', 'متراژ در هر کارتن', '۱.۴۴'],
      ['piecesPerCarton', 'تعداد در هر کارتن', '۲ قالب'],
      ['brand', 'برند', 'مرجان'],
      ['grade', 'درجه کیفی', 'درجه ۱'],
    ],
  )
})

test('tile products omit thicknessMm, glaze, and color rows when absent', () => {
  const entries = buildProductSpecEntries(
    makeProduct({
      color: null,
      glaze: null,
      thicknessMm: null,
    }),
  )

  const keys = entries.map((entry) => entry.key)
  assert.equal(keys.includes('thicknessMm'), false)
  assert.equal(keys.includes('glaze'), false)
  assert.equal(keys.includes('color'), false)
})

test('other products cleanly omit tile-only fields even if present on payload', () => {
  const entries = buildProductSpecEntries(
    makeProduct({
      productType: 'other',
      name: 'چسب خمیری',
      unit: 'bucket',
      weight: 20,
      secondaryUnit: 'kg',
      itemsPerPack: null,
      approxCoverage: '۴ تا ۵ مترمربع',
      color: 'سفید',
      glaze: 'matte',
      thicknessMm: 10,
      width: 60,
      height: 120,
      sqmPerCarton: 1.44,
      piecesPerCarton: 4,
    }),
  )

  const keys = entries.map((entry) => entry.key)
  assert.equal(keys.includes('dimensions'), false)
  assert.equal(keys.includes('thicknessMm'), false)
  assert.equal(keys.includes('glaze'), false)
  assert.equal(keys.includes('color'), false)
  assert.equal(keys.includes('sqmPerCarton'), false)
  assert.equal(keys.includes('piecesPerCarton'), false)
  assert.deepEqual(keys, ['unit', 'weight', 'secondaryUnit', 'approxCoverage', 'brand', 'grade'])
})
