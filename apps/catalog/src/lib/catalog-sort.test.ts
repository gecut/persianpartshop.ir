import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCatalogSearch } from './catalog-search'
import { catalogGlazeGroups, catalogSortParam, selectedCatalogSort } from './catalog-sort'

test('parseCatalogSearch accepts stock sorts and legacy sorts', () => {
  assert.equal(parseCatalogSearch('?sort=least_stock').sort, 'least_stock')
  assert.equal(parseCatalogSearch('?sort=newest').sort, 'newest')
})

test('selectedCatalogSort shows default for hidden or unlisted sorts', () => {
  const visibility = { showPrice: true, showStock: false }
  assert.equal(selectedCatalogSort('most_stock', visibility), 'default')
  assert.equal(selectedCatalogSort('oldest', visibility), 'default')
  assert.equal(selectedCatalogSort('expensive', visibility), 'expensive')
})

test('catalogGlazeGroups keeps only facet glazes and drops empty groups', () => {
  assert.deepEqual(catalogGlazeGroups(['nano_polish', 'matte', 'unknown']), [
    { label: 'مات', values: ['matte'] },
    { label: 'پولیش', values: ['nano_polish'] },
  ])
})

test('catalogSortParam keeps default explicit unless it equals the admin default', () => {
  assert.equal(catalogSortParam('default', 'expensive'), 'default')
  assert.equal(catalogSortParam('default', 'newest'), 'default')
  assert.equal(catalogSortParam('default', 'default'), '')
  assert.equal(catalogSortParam('cheapest', 'cheapest'), '')
  assert.equal(catalogSortParam('most_stock', 'default'), 'most_stock')
})
