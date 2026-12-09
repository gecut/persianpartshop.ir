import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ValidationError, type PayloadRequest } from 'payload'
import { computeFullNameBeforeChange } from './_compute-full-name.before-change'
import {
  computeProductFullNameFromDoc,
  getCachedDimensionName,
  mergeProductFields,
  normalizeColorField,
  normalizeThicknessMm,
  setCachedDimensionName,
} from './_computed-name'

function createPostgresReq(
  executeFn: (query: unknown) => Promise<{ rows: Record<string, unknown>[] }>,
  options?: { inTransaction?: boolean; context?: Record<string, unknown> },
): PayloadRequest {
  const txId = options?.inTransaction ? 'tx-1' : null
  return {
    context: options?.context ?? {},
    transactionID: Promise.resolve(txId),
    payload: {
      db: {
        name: 'postgres',
        drizzle: { execute: executeFn },
        sessions: txId ? { [txId]: { db: { execute: executeFn } } } : {},
      },
    },
  } as unknown as PayloadRequest
}

test('mergeProductFields preserves originalDoc on omitted/undefined PATCH keys and respects explicit null', () => {
  const originalDoc = {
    id: 1,
    productType: 'tile',
    name: 'کلکته',
    color: 'سفید',
    glaze: 'polish',
    dimension: 5,
    thicknessMm: 10,
  }

  const partial = mergeProductFields(originalDoc, {
    color: 'طوسی',
    glaze: undefined,
    dimension: null,
  })

  assert.equal(partial.name, 'کلکته')
  assert.equal(partial.productType, 'tile')
  assert.equal(partial.color, 'طوسی')
  assert.equal(partial.glaze, 'polish')
  assert.equal(partial.dimension, null)
  assert.equal(partial.thicknessMm, 10)
})

test('normalizeColorField normalizes Persian/Arabic variants and rejects non-strings', () => {
  assert.equal(normalizeColorField('قهوه‌ای تیره'), 'قهوه ای تیره')
  assert.equal(normalizeColorField('  كرم\u200cروشن  '), 'کرم روشن')
  assert.equal(normalizeColorField('   '), null)
  assert.equal(normalizeColorField(null), null)
  assert.equal(normalizeColorField(undefined), null)
  assert.throws(
    () => normalizeColorField(123),
    (err) => err instanceof ValidationError && err.data.errors[0]?.path === 'color',
  )
})

test('normalizeThicknessMm validates range (0..200], precision (<=2 decimals), and empty values', () => {
  assert.equal(normalizeThicknessMm(null), null)
  assert.equal(normalizeThicknessMm(undefined), null)
  assert.equal(normalizeThicknessMm(''), null)
  assert.equal(normalizeThicknessMm('   '), null)
  assert.equal(normalizeThicknessMm(0.01), 0.01)
  assert.equal(normalizeThicknessMm(0.1), 0.1)
  assert.equal(normalizeThicknessMm('8.5'), 8.5)
  assert.equal(normalizeThicknessMm(0.1 + 0.2), 0.3)
  assert.equal(normalizeThicknessMm(200), 200)

  for (const invalid of [0, -0.5, 200.01, 8.125, NaN, Infinity, -Infinity, 'abc', true, {}]) {
    assert.throws(
      () => normalizeThicknessMm(invalid),
      (err) => err instanceof ValidationError && err.data.errors[0]?.path === 'thicknessMm',
    )
  }
})

test('computeProductFullNameFromDoc formats tile and other docs consistently', () => {
  assert.equal(
    computeProductFullNameFromDoc(
      {
        productType: 'tile',
        name: 'کلکته',
        color: 'قهوه‌ای تیره',
        glaze: 'matte_punch',
      },
      '۶۰×۱۲۰',
    ),
    'کلکته قهوه ای تیره مات پانچ ۶۰×۱۲۰',
  )
  assert.equal(
    computeProductFullNameFromDoc({
      productType: 'tile',
      name: 'کلکته',
      color: 'سفید',
      glaze: 'polish',
      dimension: { id: 5, name: '۸۰×۸۰' },
    }),
    'کلکته سفید پولیش ۸۰×۸۰',
  )
  assert.equal(
    computeProductFullNameFromDoc({ productType: 'tile', name: 'بنتون', color: 'کرم روشن', glaze: 'matte', thicknessMm: '15' }, '۶۰×۶۰'),
    'بنتون کرم روشن مات ۶۰×۶۰ ۱۵ میلی‌متر',
  )
  assert.equal(
    computeProductFullNameFromDoc(
      {
        productType: 'other',
        name: '  چسب پودری پرسلان  ',
        color: 'سفید',
        glaze: 'matte',
      },
      '۶۰×۱۲۰',
    ),
    'چسب پودری پرسلان',
  )
})

test('computeFullNameBeforeChange merges originalDoc on partial PATCH and overrides forged fullName', async () => {
  let dbCalls = 0
  const req = createPostgresReq(async () => {
    dbCalls += 1
    return { rows: [{ name: '۶۰×۱۲۰' }] }
  })
  setCachedDimensionName(req, 5, '۶۰×۱۲۰')

  const originalDoc = {
    id: 10,
    productType: 'tile',
    name: 'آلپ',
    color: 'سفید',
    glaze: 'polish',
    dimension: 5,
  }

  // Partial PATCH changing only price with a forged fullName
  const pricePatchData: Record<string, unknown> = {
    basePricePerSqm: 450000,
    fullName: 'نام جعلی ارسالی کلاینت',
  }
  await computeFullNameBeforeChange({
    data: pricePatchData,
    originalDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(pricePatchData.fullName, 'آلپ سفید پولیش ۶۰×۱۲۰')
  assert.equal(dbCalls, 0)

  // Partial PATCH changing only color (with Arabic/ZWNJ variant)
  const colorPatchData: Record<string, unknown> = {
    color: 'قهوه‌ای تیره',
  }
  await computeFullNameBeforeChange({
    data: colorPatchData,
    originalDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(colorPatchData.color, 'قهوه ای تیره')
  assert.equal(colorPatchData.fullName, 'آلپ قهوه ای تیره پولیش ۶۰×۱۲۰')
  assert.equal(dbCalls, 0)

  // Explicit null clearing in PATCH removes cleared parts from fullName
  const clearPatchData: Record<string, unknown> = {
    color: null,
    glaze: null,
    dimension: null,
  }
  await computeFullNameBeforeChange({
    data: clearPatchData,
    originalDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(clearPatchData.fullName, 'آلپ')
  assert.equal(dbCalls, 0)
})

test('computeFullNameBeforeChange queries dimensions on cache miss and caches result in req.context', async () => {
  let dbCalls = 0
  const req = createPostgresReq(async () => {
    dbCalls += 1
    return { rows: [{ name: '۸۰×۸۰' }] }
  }, { inTransaction: true })

  const data: Record<string, unknown> = {
    productType: 'tile',
    name: 'سنگ مرمر',
    color: 'کرم روشن',
    glaze: 'super_polish',
    dimension: 7,
    fullName: 'FORGED',
  }

  await computeFullNameBeforeChange({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(dbCalls, 1)
  assert.equal(data.fullName, 'سنگ مرمر کرم روشن سوپر پولیش ۸۰×۸۰')
  assert.equal(getCachedDimensionName(req, 7), '۸۰×۸۰')

  // Missing dimension throws ValidationError on dimension
  const missingReq = createPostgresReq(async () => ({ rows: [] }))
  await assert.rejects(
    computeFullNameBeforeChange({
      data: { productType: 'tile', name: 'تست', dimension: 999 },
      operation: 'create',
      req: missingReq,
    } as unknown as Parameters<typeof computeFullNameBeforeChange>[0]),
    (err) => err instanceof ValidationError && err.data.errors[0]?.path === 'dimension',
  )
})

test('computeFullNameBeforeChange clears tile fields and keeps trimmed name for productType other', async () => {
  const req = createPostgresReq(async () => {
    throw new Error('dimensions must not be queried for other products')
  })

  const data: Record<string, unknown> = {
    productType: 'other',
    name: '  چسب خمیری  ',
    color: 'سفید',
    glaze: 'matte',
    thicknessMm: 10,
    dimension: 5,
    fullName: 'چسب خمیری سفید مات',
  }

  await computeFullNameBeforeChange({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(data.color, null)
  assert.equal(data.glaze, null)
  assert.equal(data.thicknessMm, null)
  assert.equal(data.dimension, null)
  assert.equal(data.width, null)
  assert.equal(data.height, null)
  assert.equal(data.fullName, 'چسب خمیری')
})
