import { expect, test } from 'bun:test'
import { PRODUCT_GRADE_OPTIONS, type CatalogRecord } from '@persianpart/contract'
import { browseOffline } from '@/modules/catalog/_browse-offline'
import { defaultBrowseFilters } from '@/modules/catalog/catalog-browse'

const product = (id: number, values: Partial<CatalogRecord> = {}): CatalogRecord => ({
  id, name: 'کاشی', sku: `PP-${id}`, slug: `p-${id}`, createdAt: '2026-01-01T00:00:00.000Z',
  inventorySqm: 0, stockCartons: 0, availability: 'out_of_stock', finalCustomerPricePerSqm: 100,
  ...values,
})

test('offline search applies the online dimension, grade, tag and warehouse rules before sorting', () => {
  const grade = PRODUCT_GRADE_OPTIONS[0]!
  const products = [
    product(1, { width: 60, height: 120, grade: grade.value, tags: [{ id: 1, name: 'مات' }], matchesInStockFilter: true }),
    product(2, { width: 60, height: 120, grade: grade.value, tags: [{ id: 1, name: 'مات' }], matchesInStockFilter: false, hasSupplySource: true }),
    product(3, { width: 30, height: 60, grade: grade.value, tags: [{ id: 1, name: 'مات' }], matchesInStockFilter: true }),
  ]
  const filters = { ...defaultBrowseFilters, search: 'PP-', dimension: '60x120', grades: [grade.label], tags: ['مات'], inStock: true }
  expect(browseOffline(products, filters).map(record => record.id)).toEqual([1])
  expect(browseOffline(products, { ...filters, supplyMode: true }).map(record => record.id)).toEqual([2])
  expect(browseOffline(products, { ...defaultBrowseFilters, sort: 'cheapest' }).map(record => record.id)).toEqual([1, 2, 3])
  expect(browseOffline(products, { ...defaultBrowseFilters, sort: 'default' }).map(record => record.id)).toEqual([1, 2, 3])
})

test('offline dimension filter matches a stored name written with x', () => {
  const products = [
    product(1, { dimension: { id: 4, name: '30x30', width: 30, height: 30 } }),
    product(2, { dimension: { id: 5, name: '20×20', width: 20, height: 20 } }),
  ]
  expect(browseOffline(products, { ...defaultBrowseFilters, dimension: '30×30' }).map(record => record.id)).toEqual([1])
})

test('offline browse filters by glazes (value or label) and returns empty for unknown glaze', () => {
  const products = [
    product(1, { glaze: 'matte' }),
    product(2, { glaze: 'nano_polish' }),
    product(3, { glaze: null }),
  ]
  expect(browseOffline(products, { ...defaultBrowseFilters, glazes: ['matte'] }).map(record => record.id)).toEqual([1])
  expect(browseOffline(products, { ...defaultBrowseFilters, glazes: ['matte', 'نانو پولیش'] }).map(record => record.id)).toEqual([1, 2])
  expect(browseOffline(products, { ...defaultBrowseFilters, glazes: ['unknown_glaze'] })).toEqual([])
})

test('offline search matches fullName, baseName, and name, and default sort prefers fullName', () => {
  const products = [
    product(1, { name: 'طرح قدیم', baseName: 'کلکته', fullName: 'کلکته سفید پولیش ۶۰×۱۲۰' }),
    product(2, { name: 'آلپ طوسی', baseName: 'آلپ', fullName: 'آلپ طوسی مات ۶۰×۶۰' }),
  ]
  expect(browseOffline(products, { ...defaultBrowseFilters, search: 'پولیش' }).map(record => record.id)).toEqual([1])
  expect(browseOffline(products, { ...defaultBrowseFilters, search: 'کلکته' }).map(record => record.id)).toEqual([1])
  expect(browseOffline(products, { ...defaultBrowseFilters, search: 'قدیم' }).map(record => record.id)).toEqual([1])
  expect(browseOffline(products, { ...defaultBrowseFilters, sort: 'default' }).map(record => record.id)).toEqual([2, 1])
})

test('default sorts by baseName then grade, not by the full name', () => {
  const products = [
    product(1, { name: 'الف سفید', baseName: 'الف', fullName: 'الف سفید', grade: 'grade_d' }),
    product(2, { name: 'الف کرم', baseName: 'الف', fullName: 'الف کرم', grade: 'cg3' }),
    product(3, { name: 'الف طوسی', baseName: 'الف', fullName: 'الف طوسی', grade: 'grade_1' }),
    product(4, { name: 'آ', baseName: 'ب', fullName: 'آ', grade: 'grade_1' }),
  ]
  expect(browseOffline(products, { ...defaultBrowseFilters, sort: 'default' }).map(record => record.id)).toEqual([3, 2, 1, 4])
})

const stocked = [
  product(1, { inventorySqm: 5, sqmPerCarton: 1.44 }),
  product(2, { inventorySqm: 0, sqmPerCarton: 1.44 }),
  product(3, { inventorySqm: 50, sqmPerCarton: 1.44 }),
  product(4, { inventorySqm: 1, sqmPerCarton: 1.44 }),
]

test('most_stock puts the largest balance first and unsellable products last', () => {
  expect(browseOffline(stocked, { ...defaultBrowseFilters, sort: 'most_stock' }).map(record => record.id)).toEqual([3, 1, 2, 4])
})

test('least_stock orders sellable products ascending and still puts unsellable ones last', () => {
  expect(browseOffline(stocked, { ...defaultBrowseFilters, sort: 'least_stock' }).map(record => record.id)).toEqual([1, 3, 2, 4])
})
