import { expect, test } from 'bun:test'
import { selectedSortFor } from './_sort-selection'

test('a hidden stock sort shows default as selected', () => {
  expect(selectedSortFor('most_stock', { showPrice: true, showStock: false })).toBe('default')
})

test('legacy newest and oldest show default as selected', () => {
  expect(selectedSortFor('newest', { showPrice: true, showStock: true })).toBe('default')
  expect(selectedSortFor('oldest', { showPrice: true, showStock: true })).toBe('default')
})

test('a visible sort stays selected', () => {
  expect(selectedSortFor('least_stock', { showPrice: true, showStock: true })).toBe('least_stock')
})
