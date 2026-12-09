import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ValidationError, type PayloadRequest } from 'payload'
import { computeFullNameBeforeChange } from './_compute-full-name.before-change'
import { getCachedDimensionName } from './_computed-name'
import { syncSlugAndDimensions } from './_sync-slug-and-dimensions.before-validate'

function createTxReq(
  executeFn: (query: unknown) => Promise<{ rows: Record<string, unknown>[] }>,
): PayloadRequest {
  const txId = 'tx-1'
  return {
    context: {},
    transactionID: Promise.resolve(txId),
    payload: {
      db: {
        name: 'postgres',
        drizzle: { execute: executeFn },
        sessions: { [txId]: { db: { execute: executeFn } } },
      },
      find: async () => ({ totalDocs: 0, docs: [] }),
    },
  } as unknown as PayloadRequest
}

test('invalid carton factors are field errors; they are never rounded into zero', async () => {
  for (const sqmPerCarton of [0, null, 0.001, 1.2345, -1, Infinity]) {
    await assert.rejects(syncSlugAndDimensions({ data: { sku: 'X', productType: 'tile', sqmPerCarton }, operation: 'create', req: {} } as unknown as Parameters<typeof syncSlugAndDimensions>[0]), error => error instanceof ValidationError && error.data.errors[0]?.path === 'sqmPerCarton')
  }
})

test('three-decimal carton factors are accepted as-is', async () => {
  const data = await syncSlugAndDimensions({ data: { sku: 'X', productType: 'tile', sqmPerCarton: 1.092 }, operation: 'create', req: {} } as unknown as Parameters<typeof syncSlugAndDimensions>[0])
  assert.equal(data.sqmPerCarton, 1.092)
})

test('beforeValidate clears tile fields when productType is other without querying dimensions', async () => {
  let dbCalls = 0
  const req = createTxReq(async () => {
    dbCalls += 1
    return { rows: [] }
  })

  const data: Record<string, unknown> = {
    sku: 'ADH-1',
    name: '  چسب کاشی پرسلان  ',
    productType: 'other',
    color: 'سفید',
    glaze: 'matte',
    thicknessMm: 12,
    dimension: 5,
  }

  await syncSlugAndDimensions({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof syncSlugAndDimensions>[0])

  assert.equal(dbCalls, 0)
  assert.equal(data.color, null)
  assert.equal(data.glaze, null)
  assert.equal(data.thicknessMm, null)
  assert.equal(data.dimension, null)
  assert.equal(data.width, null)
  assert.equal(data.height, null)
  assert.equal(data.fullName, 'چسب کاشی پرسلان')
})

test('beforeValidate normalizes color and validates/normalizes thicknessMm', async () => {
  const req = createTxReq(async () => ({ rows: [] }))

  const data: Record<string, unknown> = {
    sku: 'TILE-1',
    name: 'پرشیا',
    productType: 'tile',
    color: 'قهوه‌ای تیره',
    thicknessMm: '8.5',
    glaze: 'matte_porcelain',
  }

  await syncSlugAndDimensions({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof syncSlugAndDimensions>[0])

  assert.equal(data.color, 'قهوه ای تیره')
  assert.equal(data.thicknessMm, 8.5)
  assert.equal(data.fullName, 'پرشیا قهوه ای تیره مات پرسلان ۸٫۵ میلی‌متر')

  for (const invalidThickness of [0, -1, 200.01, 8.125, Infinity, 'abc']) {
    await assert.rejects(
      syncSlugAndDimensions({
        data: { sku: 'TILE-2', name: 'تست', productType: 'tile', thicknessMm: invalidThickness },
        operation: 'create',
        req,
      } as unknown as Parameters<typeof syncSlugAndDimensions>[0]),
      (err) => err instanceof ValidationError && err.data.errors[0]?.path === 'thicknessMm',
    )
  }
})

test('beforeValidate caches dimensionName in req.context so beforeChange avoids duplicate dimension queries', async () => {
  let dbCalls = 0
  const req = createTxReq(async () => {
    dbCalls += 1
    return { rows: [{ width: 60, height: 120, name: '۶۰×۱۲۰' }] }
  })

  const data: Record<string, unknown> = {
    sku: 'TILE-60120',
    name: 'کلکته',
    productType: 'tile',
    color: 'قهوه‌ای تیره',
    glaze: 'polish',
    dimension: 5,
    fullName: 'FORGED',
  }

  await syncSlugAndDimensions({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof syncSlugAndDimensions>[0])

  assert.equal(dbCalls, 1)
  assert.equal(data.width, 60)
  assert.equal(data.height, 120)
  assert.equal(data.fullName, 'کلکته قهوه ای تیره پولیش ۶۰×۱۲۰')
  assert.equal(getCachedDimensionName(req, 5), '۶۰×۱۲۰')

  await computeFullNameBeforeChange({
    data,
    operation: 'create',
    req,
  } as unknown as Parameters<typeof computeFullNameBeforeChange>[0])

  assert.equal(dbCalls, 1)
  assert.equal(data.fullName, 'کلکته قهوه ای تیره پولیش ۶۰×۱۲۰')
})

test('beforeValidate handles PATCH partial update and explicit dimension clearing (null)', async () => {
  let dbCalls = 0
  const req = createTxReq(async () => {
    dbCalls += 1
    return { rows: [{ width: 80, height: 80, name: '۸۰×۸۰' }] }
  })

  const originalDoc = {
    id: 42,
    sku: 'TILE-42',
    slug: 'tile-42',
    productType: 'tile',
    name: 'مرجان',
    color: 'سفید',
    glaze: 'matte',
    dimension: 8,
    width: 80,
    height: 80,
    sqmPerCarton: 1.92,
    piecesPerCarton: 3,
    inventorySqm: 10,
  }

  // Partial PATCH changing only basePricePerSqm preserves originalDoc specs and dimension
  const pricePatch: Record<string, unknown> = { basePricePerSqm: 620000 }
  await syncSlugAndDimensions({
    data: pricePatch,
    originalDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof syncSlugAndDimensions>[0])

  assert.equal(dbCalls, 1)
  assert.equal(pricePatch.fullName, 'مرجان سفید مات ۸۰×۸۰')

  // Clearing dimension to null drops width/height and removes dimensionName from fullName
  const clearDimPatch: Record<string, unknown> = { dimension: null }
  await syncSlugAndDimensions({
    data: clearDimPatch,
    originalDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof syncSlugAndDimensions>[0])

  assert.equal(dbCalls, 1)
  assert.equal(clearDimPatch.width, null)
  assert.equal(clearDimPatch.height, null)
  assert.equal(clearDimPatch.fullName, 'مرجان سفید مات')
})
