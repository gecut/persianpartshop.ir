import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PRODUCT_GLAZE_OPTIONS } from '@persianpart/contract'
import {
  assertValidNormalizedColors,
  findInvalidNormalizedColors,
  normalizeExistingProductRow,
} from './20261130-tile-specs-backfill'

test('strips only trailing glaze word so base design prefix is preserved (ماتیسا مات)', () => {
  const result = normalizeExistingProductRow({
    id: 1,
    name: 'ماتیسا مات',
    productType: 'tile',
    color: 'سفید',
    dimensionName: '۶۰×۱۲۰',
  })

  assert.equal(result.name, 'ماتیسا')
  assert.equal(result.color, 'سفید')
  assert.equal(result.glaze, 'matte')
  assert.equal(result.thicknessMm, null)
  assert.equal(result.fullName, 'ماتیسا سفید مات ۶۰×۱۲۰')
})

test('strips trailing glaze and duplicate trailing color without duplicating fullName (کلکته گلد پولیش)', () => {
  const result = normalizeExistingProductRow({
    id: 2,
    name: 'کلکته گلد پولیش',
    productType: 'tile',
    color: 'گلد',
    dimensionName: '۸۰×۸۰',
  })

  assert.equal(result.name, 'کلکته')
  assert.equal(result.color, 'گلد')
  assert.equal(result.glaze, 'polish')
  assert.equal(result.fullName, 'کلکته گلد پولیش ۸۰×۸۰')
})

test('leaves unmatched glaze-like words intact and respects word boundaries (مهسرام ... لعابدار)', () => {
  const glazed = normalizeExistingProductRow({
    id: 3,
    name: 'مهسرام طوسی لعابدار',
    productType: 'tile',
    color: 'طوسی',
  })
  assert.equal(glazed.name, 'مهسرام طوسی لعابدار')
  assert.equal(glazed.glaze, null)
  assert.equal(glazed.fullName, 'مهسرام طوسی لعابدار طوسی')

  const compoundMat = normalizeExistingProductRow({
    id: 4,
    name: 'طرح ترامات',
    productType: 'tile',
    color: null,
  })
  assert.equal(compoundMat.name, 'طرح ترامات')
  assert.equal(compoundMat.glaze, null)

  const zwnjCompound = normalizeExistingProductRow({
    id: 5,
    name: 'طرح بی‌سفید',
    productType: 'tile',
    color: 'سفید',
  })
  assert.equal(zwnjCompound.name, 'طرح بی‌سفید')
})

test('extracts thicknessMm from parenthesized and trailing patterns with Persian/Arabic digits', () => {
  const persianDigits = normalizeExistingProductRow({
    id: 10,
    name: 'آلپ سفید (۲۰ میل)',
    productType: 'tile',
    color: 'سفید',
    dimensionName: '۱۲۰×۲۸۰',
  })
  assert.equal(persianDigits.thicknessMm, 20)
  assert.equal(persianDigits.name, 'آلپ')
  assert.equal(persianDigits.fullName, 'آلپ سفید ۱۲۰×۲۸۰')

  const compactMil = normalizeExistingProductRow({
    id: 11,
    name: 'ماربل کرم (14میل) پولیش',
    productType: 'tile',
    color: 'کرم',
  })
  assert.equal(compactMil.thicknessMm, 14)
  assert.equal(compactMil.glaze, 'polish')
  assert.equal(compactMil.name, 'ماربل')
  assert.equal(compactMil.fullName, 'ماربل کرم پولیش')

  const mmPattern = normalizeExistingProductRow({
    id: 12,
    name: 'تراورتن بژ (16mm)',
    productType: 'tile',
    color: 'بژ',
  })
  assert.equal(mmPattern.thicknessMm, 16)
  assert.equal(mmPattern.name, 'تراورتن')

  const decimalArabicDigits = normalizeExistingProductRow({
    id: 13,
    name: 'ستون طوسی (١٢٫۵ میل)',
    productType: 'tile',
    color: 'طوسی',
  })
  assert.equal(decimalArabicDigits.thicknessMm, 12.5)
  assert.equal(decimalArabicDigits.name, 'ستون')

  const spacedMm = normalizeExistingProductRow({
    id: 14,
    name: 'پرشین (10 mm)',
    productType: 'tile',
  })
  assert.equal(spacedMm.thicknessMm, 10)
  assert.equal(spacedMm.name, 'پرشین')

  const trailingNoParens = normalizeExistingProductRow({
    id: 15,
    name: 'آرتا 8.5mm',
    productType: 'tile',
  })
  assert.equal(trailingNoParens.thicknessMm, 8.5)
  assert.equal(trailingNoParens.name, 'آرتا')
})

test('ignores plain model numbers and out-of-range or over-precision thickness tokens', () => {
  const modelNumber = normalizeExistingProductRow({
    id: 20,
    name: 'اسپینا 1260',
    productType: 'tile',
    color: 'کرم',
  })
  assert.equal(modelNumber.thicknessMm, null)
  assert.equal(modelNumber.name, 'اسپینا 1260')

  const tooThick = normalizeExistingProductRow({
    id: 21,
    name: 'تست (250mm)',
    productType: 'tile',
  })
  assert.equal(tooThick.thicknessMm, null)
  assert.equal(tooThick.name, 'تست (250mm)')

  const zeroThick = normalizeExistingProductRow({
    id: 22,
    name: 'تست (0 میل)',
    productType: 'tile',
  })
  assert.equal(zeroThick.thicknessMm, null)
  assert.equal(zeroThick.name, 'تست (0 میل)')

  const threeDecimals = normalizeExistingProductRow({
    id: 23,
    name: 'تست (12.345mm)',
    productType: 'tile',
  })
  assert.equal(threeDecimals.thicknessMm, null)
  assert.equal(threeDecimals.name, 'تست (12.345mm)')
})

test('normalizes قهوه‌ای تیره -> قهوه ای تیره and strips multi-word trailing colors', () => {
  const darkBrown = normalizeExistingProductRow({
    id: 30,
    name: 'هما قهوه‌ای تیره مات',
    productType: 'tile',
    color: 'قهوه‌ای تیره',
    dimensionName: '۶۰×۱۲۰',
  })
  assert.equal(darkBrown.color, 'قهوه ای تیره')
  assert.equal(darkBrown.glaze, 'matte')
  assert.equal(darkBrown.name, 'هما')
  assert.equal(darkBrown.fullName, 'هما قهوه ای تیره مات ۶۰×۱۲۰')

  const lightCream = normalizeExistingProductRow({
    id: 31,
    name: 'ولورا کرم روشن',
    productType: 'tile',
    color: '  كرم\u200cروشن  ',
  })
  assert.equal(lightCream.color, 'کرم روشن')
  assert.equal(lightCream.name, 'ولورا')
  assert.equal(lightCream.fullName, 'ولورا کرم روشن')
})

test('productType other clears color, glaze, thicknessMm and sets fullName = name.trim()', () => {
  const result = normalizeExistingProductRow({
    id: 40,
    name: '  چسب پودری پرسلان (۲۰ میل) سفید مات  ',
    productType: 'other',
    color: 'سفید',
    glaze: 'matte',
    thicknessMm: 20,
    dimensionName: '۶۰×۱۲۰',
  })

  assert.equal(result.productType, 'other')
  assert.equal(result.name, 'چسب پودری پرسلان (۲۰ میل) سفید مات')
  assert.equal(result.color, null)
  assert.equal(result.glaze, null)
  assert.equal(result.thicknessMm, null)
  assert.equal(result.fullName, 'چسب پودری پرسلان (۲۰ میل) سفید مات')
})

test('guards against emptying name when name === color, glaze, or thickness token', () => {
  const sameAsColor = normalizeExistingProductRow({
    id: 50,
    name: '  گلد  ',
    productType: 'tile',
    color: 'گلد',
  })
  assert.equal(sameAsColor.name, 'گلد')
  assert.equal(sameAsColor.color, 'گلد')

  const sameAsMultiColor = normalizeExistingProductRow({
    id: 51,
    name: 'کرم روشن',
    productType: 'tile',
    color: 'کرم روشن',
  })
  assert.equal(sameAsMultiColor.name, 'کرم روشن')

  const onlyGlaze = normalizeExistingProductRow({
    id: 52,
    name: 'مات',
    productType: 'tile',
  })
  assert.equal(onlyGlaze.name, 'مات')
  assert.equal(onlyGlaze.glaze, null)

  const onlyThickness = normalizeExistingProductRow({
    id: 53,
    name: '(۲۰ میل)',
    productType: 'tile',
  })
  assert.equal(onlyThickness.name, '(۲۰ میل)')
  assert.equal(onlyThickness.thicknessMm, null)
})

test('matches longest-first glazes across all 12 standard options', () => {
  const cases: Array<{ suffix: string; expected: string }> = [
    { suffix: 'مات پانچ پرسلان', expected: 'matte_punch_porcelain' },
    { suffix: 'مات پرسلان', expected: 'matte_porcelain' },
    { suffix: 'مات پانچ', expected: 'matte_punch' },
    { suffix: 'نانو پولیش', expected: 'nano_polish' },
    { suffix: 'سمی پولیش', expected: 'semi_polish' },
    { suffix: 'سوپر پولیش', expected: 'super_polish' },
    { suffix: 'مات', expected: 'matte' },
    { suffix: 'پولیش پانچ', expected: 'polish_punch' },
    { suffix: 'پولیش', expected: 'polish' },
    { suffix: 'ابریشمی', expected: 'silky' },
    { suffix: 'چرمی', expected: 'leather' },
    { suffix: 'براق', expected: 'glossy' },
  ]

  assert.equal(cases.length, PRODUCT_GLAZE_OPTIONS.length)

  for (const [idx, item] of cases.entries()) {
    const res = normalizeExistingProductRow({
      id: 100 + idx,
      name: `طرح تست ${item.suffix}`,
      productType: 'tile',
    })
    assert.equal(res.glaze, item.expected, `Expected ${item.suffix} -> ${item.expected}`)
    assert.equal(res.name, 'طرح تست')
  }

  const zwnjSemiPolish = normalizeExistingProductRow({
    id: 150,
    name: 'سرامیک سمي\u200cپوليش',
    productType: 'tile',
  })
  assert.equal(zwnjSemiPolish.glaze, 'semi_polish')
  assert.equal(zwnjSemiPolish.name, 'سرامیک')
})

test('maps the legacy factory word ترانس onto the polish glazes', () => {
  for (const [idx, item] of [
    { suffix: 'ترانس', expected: 'polish' },
    { suffix: 'ترانس پانچ', expected: 'polish_punch' },
  ].entries()) {
    const res = normalizeExistingProductRow({ id: 160 + idx, name: `طرح تست ${item.suffix}`, productType: 'tile' })
    assert.equal(res.glaze, item.expected, `Expected ${item.suffix} -> ${item.expected}`)
    assert.equal(res.name, 'طرح تست')
  }
})

test('supports snake_case Postgres row columns and is idempotent on re-run', () => {
  const firstRun = normalizeExistingProductRow({
    id: 200,
    name: 'آلپ قهوه\u200cای تیره مات پانچ (۱۴ میل)',
    product_type: null,
    color: 'قهوه‌ای تیره',
    glaze: null,
    thickness_mm: null,
    dimension_name: '۱۲۰×۲۸۰',
  })

  assert.equal(firstRun.productType, 'tile')
  assert.equal(firstRun.name, 'آلپ')
  assert.equal(firstRun.color, 'قهوه ای تیره')
  assert.equal(firstRun.glaze, 'matte_punch')
  assert.equal(firstRun.thicknessMm, 14)
  assert.equal(firstRun.fullName, 'آلپ قهوه ای تیره مات پانچ ۱۲۰×۲۸۰')

  const secondRun = normalizeExistingProductRow({
    id: firstRun.id,
    name: firstRun.name,
    product_type: firstRun.productType,
    color: firstRun.color,
    glaze: firstRun.glaze,
    thickness_mm: String(firstRun.thicknessMm),
    dimension_name: '۱۲۰×۲۸۰',
  })

  assert.deepEqual(secondRun, firstRun)
})

test('preserves existing glaze and thicknessMm safely without corrupting name', () => {
  const matchingGlaze = normalizeExistingProductRow({
    id: 210,
    name: 'ماتیسا مات',
    productType: 'tile',
    glaze: 'matte',
    thicknessMm: '10.50',
  })
  assert.equal(matchingGlaze.name, 'ماتیسا')
  assert.equal(matchingGlaze.glaze, 'matte')
  assert.equal(matchingGlaze.thicknessMm, 10.5)
  assert.equal(matchingGlaze.fullName, 'ماتیسا مات')

  const differentGlaze = normalizeExistingProductRow({
    id: 211,
    name: 'طرح براق',
    productType: 'tile',
    glaze: 'matte',
  })
  assert.equal(differentGlaze.name, 'طرح براق')
  assert.equal(differentGlaze.glaze, 'matte')
  assert.equal(differentGlaze.fullName, 'طرح براق مات')
})

test('removes repeated suffixes and equivalent dimensions in a single pass', () => {
  const dimensionName = '۶۰×۱۲۰'
  const result = normalizeExistingProductRow({
    id: 212,
    name: 'طرح سفید مات مات 120 x 60 (۲۰ میل)',
    color: 'سفید',
    dimensionName,
  })

  assert.equal(result.name, 'طرح')
  assert.equal(result.glaze, 'matte')
  assert.equal(result.thicknessMm, 20)
  assert.equal(result.fullName, 'طرح سفید مات ۶۰×۱۲۰')
  assert.deepEqual(normalizeExistingProductRow({ ...result, dimensionName }), result)
  assert.equal(normalizeExistingProductRow({ id: 213, name: 'طرح 160x120', dimensionName }).name, 'طرح 160x120')
  assert.equal(normalizeExistingProductRow({ id: 214, name: '۶۰×۱۲۰', dimensionName }).fullName, '۶۰×۱۲۰')
})

test('assertValidNormalizedColors validates tile colors pre-CAST and ignores other products', () => {
  assert.doesNotThrow(() =>
    assertValidNormalizedColors([
      { id: 1, productType: 'tile', color: 'قهوه‌ای تیره' },
      { id: 2, product_type: 'tile', color: '  كرم\u200cروشن ' },
      { id: 3, productType: 'other', color: 'رنگ نامعتبر قدیمی' },
      { id: 4, productType: null, color: null },
    ]),
  )

  const issues = findInvalidNormalizedColors([
    { id: 10, productType: 'tile', color: 'بنفش عجیب' },
    { id: 11, productType: 'other', color: 'نامشخص' },
  ])
  assert.equal(issues.length, 1)
  assert.equal(issues[0]?.id, 10)
  assert.equal(issues[0]?.normalizedColor, 'بنفش عجیب')

  assert.throws(
    () =>
      assertValidNormalizedColors([
        { id: 10, productType: 'tile', color: 'بنفش عجیب' },
      ]),
    /Invalid product color values.*#10/,
  )

  assert.throws(
    () =>
      normalizeExistingProductRow({
        id: 12,
        name: 'تست',
        productType: 'tile',
        color: 'بنفش عجیب',
      }),
    /Invalid color for product #12/,
  )
})
