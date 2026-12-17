import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CATALOG_SORT_OPTIONS,
  PRODUCT_GRADE_OPTIONS,
  compareCatalogDefault,
  effectiveCatalogSort,
  gradeRank,
  isSellableStock,
  visibleCatalogSorts,
} from './catalog-sort'
import { CatalogBrowseInputSchema, PRODUCT_GLAZE_GROUPS, PRODUCT_GLAZE_VALUES } from './catalog'
import { PublicCatalogSortSchema } from './public-catalog'

test('PRODUCT_GRADE_OPTIONS order', () => {
  assert.deepEqual(
    PRODUCT_GRADE_OPTIONS.map((option) => option.value),
    ['grade_1', 'grade_2', 'grade_3', 'grade_4', 'cg3', 'grade_c', 'grade_d'],
  )
})

test('gradeRank unknown is last', () => {
  assert.equal(gradeRank(null), Infinity)
  assert.equal(gradeRank(undefined), Infinity)
  assert.equal(gradeRank('x'), Infinity)
  assert.equal(gradeRank('cg3'), 4)
})

test('compareCatalogDefault orders base name then grade', () => {
  const items = [
    { id: 1, baseName: 'ب', grade: 'grade_1', fullName: null },
    { id: 2, baseName: 'الف', grade: 'grade_d', fullName: null },
    { id: 3, baseName: 'الف', grade: 'cg3', fullName: null },
    { id: 4, baseName: 'الف', grade: 'grade_2', fullName: null },
  ]
  assert.deepEqual(
    [...items].sort(compareCatalogDefault).map((item) => item.grade),
    ['grade_2', 'cg3', 'grade_d', 'grade_1'],
  )
})

test('compareCatalogDefault falls back to fullName then id', () => {
  const items = [
    { id: 9, baseName: 'الف', grade: 'grade_1', fullName: 'الف ۶۰×۱۲۰' },
    { id: 5, baseName: 'الف', grade: 'grade_1', fullName: 'الف ۳۰×۶۰' },
    { id: 2, baseName: 'الف', grade: 'grade_1', fullName: 'الف ۶۰×۱۲۰' },
  ]
  assert.deepEqual([...items].sort(compareCatalogDefault).map((item) => item.id), [5, 2, 9])
})

test('visibleCatalogSorts hides stock and price', () => {
  const values = (showPrice: boolean, showStock: boolean) =>
    visibleCatalogSorts({ showPrice, showStock }).map((option) => option.value)
  assert.deepEqual(values(false, false), ['default'])
  assert.deepEqual(values(true, false), ['default', 'expensive', 'cheapest'])
  assert.deepEqual(values(false, true), ['default', 'most_stock', 'least_stock'])
  assert.deepEqual(values(true, true), ['default', 'expensive', 'cheapest', 'most_stock', 'least_stock'])
  assert.ok(!CATALOG_SORT_OPTIONS.some((option) => ['newest', 'oldest'].includes(option.value)))
})

test('effectiveCatalogSort falls back for hidden sorts only', () => {
  assert.equal(effectiveCatalogSort('most_stock', { showPrice: true, showStock: false }), 'default')
  assert.equal(effectiveCatalogSort('cheapest', { showPrice: false, showStock: true }), 'default')
  assert.equal(effectiveCatalogSort('least_stock', { showPrice: false, showStock: true }), 'least_stock')
  assert.equal(effectiveCatalogSort('newest', { showPrice: false, showStock: false }), 'newest')
})

test('isSellableStock mirrors the in-stock filter rule', () => {
  assert.equal(isSellableStock({ productType: 'tile', inventorySqm: 2.4, sqmPerCarton: 1.44 }), true)
  assert.equal(isSellableStock({ productType: 'tile', inventorySqm: 1, sqmPerCarton: 1.44 }), false)
  assert.equal(isSellableStock({ productType: 'other', inventorySqm: 0.5 }), true)
  assert.equal(isSellableStock({ productType: 'tile', inventorySqm: 0, sqmPerCarton: null }), false)
})

test('schemas accept new and legacy sorts', () => {
  assert.equal(CatalogBrowseInputSchema.parse({ sort: 'least_stock' }).sort, 'least_stock')
  assert.equal(PublicCatalogSortSchema.parse('oldest'), 'oldest')
  assert.equal(PublicCatalogSortSchema.parse('most_stock'), 'most_stock')
})

test('PRODUCT_GLAZE_GROUPS covers every glaze exactly once', () => {
  const grouped = PRODUCT_GLAZE_GROUPS.flatMap((group) => group.values)
  assert.equal(new Set(grouped).size, grouped.length)
  assert.deepEqual([...grouped].sort(), [...PRODUCT_GLAZE_VALUES].sort())
  assert.deepEqual(PRODUCT_GLAZE_GROUPS.map((group) => group.label), ['مات', 'پولیش', 'ترانس', 'سایر'])
})
