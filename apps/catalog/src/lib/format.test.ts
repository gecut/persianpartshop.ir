import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PRODUCT_GLAZE_OPTIONS } from '@persianpart/contract'
import {
  formatColor,
  formatGlaze,
  formatProductName,
  formatThicknessMm,
  hasColorInName,
  hasDimensionInName,
  sortGlazeValues,
} from './format'

test('formatProductName prefers non-empty fullName and falls back to name', () => {
  assert.equal(
    formatProductName({ name: 'کلکته', fullName: 'کلکته سفید پولیش ۶۰×۱۲۰' }),
    'کلکته سفید پولیش ۶۰×۱۲۰',
  )
  assert.equal(
    formatProductName({ name: 'کلکته', fullName: '   ' }),
    'کلکته',
  )
  assert.equal(
    formatProductName({ name: 'کلکته', fullName: null }),
    'کلکته',
  )
  assert.equal(formatProductName({ name: 'چسب پودری' }), 'چسب پودری')
})

test('formatGlaze maps all @persianpart/contract glaze values to Persian labels', () => {
  for (const option of PRODUCT_GLAZE_OPTIONS) {
    assert.equal(formatGlaze(option.value), option.label)
  }
  assert.equal(formatGlaze(null), '')
  assert.equal(formatGlaze('  '), '')
})

test('formatColor normalizes ZWNJ/Arabic variants and maps @persianpart/contract colors', () => {
  assert.equal(formatColor('قهوه‌ای تیره'), 'قهوه ای تیره')
  assert.equal(formatColor('سفيد'), 'سفید')
  assert.equal(formatColor(''), '')
  assert.equal(formatColor(null), '')
})

test('formatThicknessMm formats positive thickness in Persian digits and میلی‌متر', () => {
  assert.equal(formatThicknessMm(20), '۲۰ میلی\u200Cمتر')
  assert.equal(formatThicknessMm(9.5), '۹.۵ میلی\u200Cمتر')
  assert.equal(formatThicknessMm(10.25), '۱۰.۲۵ میلی\u200Cمتر')
  assert.equal(formatThicknessMm(0), '')
  assert.equal(formatThicknessMm(-5), '')
  assert.equal(formatThicknessMm(null), '')
})

test('hasDimensionInName detects represented dimensions regardless of digit script or x/× separator', () => {
  assert.equal(
    hasDimensionInName('کلکته سفید پولیش ۶۰×۱۲۰', '60×120', 60, 120),
    true,
  )
  assert.equal(
    hasDimensionInName('کلکته سفید پولیش 60x120', '60×120', 60, 120),
    true,
  )
  assert.equal(
    hasDimensionInName('کلکته سفید پولیش 120 × 60', '60×120', 60, 120),
    true,
  )
  assert.equal(
    hasDimensionInName('کلکته سفید پولیش', '60×120', 60, 120),
    false,
  )
  assert.equal(
    hasDimensionInName('کلکته 160×1200', '60×120', 60, 120),
    false,
  )
})

test('hasColorInName detects normalized color inside fullName', () => {
  assert.equal(hasColorInName('کلکته قهوه‌ای تیره مات', 'قهوه ای تیره'), true)
  assert.equal(hasColorInName('کلکته مات', 'سفید'), false)
})

test('sortGlazeValues orders glazes by @persianpart/contract canonical order', () => {
  assert.deepEqual(sortGlazeValues(['glossy', 'matte', 'polish']), [
    'matte',
    'polish',
    'glossy',
  ])
})
