import assert from 'node:assert/strict'
import test from 'node:test'
import { extractScanToken } from './_scan-token'

test('extractScanToken reads the printed label URL', () => {
  assert.equal(extractScanToken('HTTPS://CATALOG.PERSIANPARTSHOP.IR/Q/ABCD2345'), 'ABCD2345')
  assert.equal(extractScanToken('https://catalog.example.com/Q/abcd2345?utm=x'), 'ABCD2345')
  assert.equal(extractScanToken('/Q/ABCD2345/'), 'ABCD2345')
})

test('extractScanToken accepts a typed token', () => {
  assert.equal(extractScanToken('  abcd2345 '), 'ABCD2345')
})

test('extractScanToken rejects foreign or malformed codes', () => {
  assert.equal(extractScanToken('https://example.com/product/42'), null)
  assert.equal(extractScanToken('https://catalog.example.com/Q/ABCD234'), null)
  assert.equal(extractScanToken('https://catalog.example.com/Q/ABCD23450'), null)
  assert.equal(extractScanToken('https://catalog.example.com/Q/ABCD2340'), null)
  assert.equal(extractScanToken(''), null)
  assert.equal(extractScanToken(null), null)
})
