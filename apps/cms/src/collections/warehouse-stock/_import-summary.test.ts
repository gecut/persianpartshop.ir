import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StockImportRow } from '@persianpart/contract'
import { summarizeImport } from './_import-summary'

const row = (patch: Partial<StockImportRow>): StockImportRow => ({ rowNumber: 1, productUpdatedAt: '2026-11-01T00:00:00.000Z', productId: 1, sku: 'A', name: 'a', previousInventory: null, revision: null, previousPrice: null, ...patch })

test('stock import counts real stock changes and zeroed missing products', () => {
  const summary = summarizeImport('stock', [
    row({ inventorySqm: 10, previousInventory: 4 }),
    row({ inventorySqm: 4, previousInventory: 4 }),
    row({ inventorySqm: 0, previousInventory: 7, missingFromFile: true, rowNumber: 0 }),
  ], 'مرکزی')
  assert.equal(summary.subject, 'موجودی انبار مرکزی')
  assert.equal(summary.details, 'بارگذاری فایل موجودی، 3 ردیف، 2 تغییر موجودی، 1 کالای غایب صفر شد')
  assert.equal(summary.changedRows, 2)
})

test('price import has no warehouse and counts only price changes', () => {
  const summary = summarizeImport('price', [row({ basePricePerSqm: 100, previousPrice: 90 }), row({ basePricePerSqm: 90, previousPrice: 90 })], null)
  assert.equal(summary.subject, 'قیمت کالاها')
  assert.equal(summary.details, 'بارگذاری فایل قیمت، 2 ردیف، 1 تغییر قیمت')
  assert.equal(summary.changedRows, 1)
})
