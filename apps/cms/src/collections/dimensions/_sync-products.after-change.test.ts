import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PayloadRequest } from 'payload'
import { syncProductDimensions } from './_sync-products.after-change'

interface CapturedQuery {
  text: string
  params: unknown[]
}

function flattenSqlQuery(query: unknown): CapturedQuery {
  if (!query || typeof query !== 'object' || !('queryChunks' in query)) {
    return { text: String(query), params: [] }
  }
  const chunks = (query as { queryChunks: unknown[] }).queryChunks
  let text = ''
  const params: unknown[] = []
  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object' && 'value' in chunk && Array.isArray((chunk as { value: unknown }).value)) {
      text += ((chunk as { value: string[] }).value).join('')
    } else {
      params.push(chunk)
      text += `$${params.length}`
    }
  }
  return { text: text.replace(/\s+/g, ' ').trim(), params }
}

function createTxReq(
  executeTx: (query: unknown) => Promise<{ rows: Record<string, unknown>[] }>,
  options?: { inTransaction?: boolean; executePool?: (query: unknown) => Promise<{ rows: Record<string, unknown>[] }> },
): PayloadRequest {
  const inTransaction = options?.inTransaction ?? true
  const txId = inTransaction ? 'tx-1' : null
  const poolExecute =
    options?.executePool ??
    (async () => {
      throw new Error('Must execute inside the active req transaction, not the outer pool')
    })

  return {
    context: {},
    transactionID: Promise.resolve(txId),
    payload: {
      db: {
        name: 'postgres',
        drizzle: { execute: poolExecute },
        sessions: txId ? { [txId]: { db: { execute: executeTx } } } : {},
      },
    },
  } as unknown as PayloadRequest
}

test('skips create operations and unchanged name/width/height without touching DB', async () => {
  let dbCalls = 0
  const req = createTxReq(async () => {
    dbCalls += 1
    return { rows: [] }
  })

  const doc = { id: 5, name: '۶۰×۱۲۰', width: 60, height: 120, isActive: false }

  const createRes = await syncProductDimensions({
    doc,
    previousDoc: {},
    operation: 'create',
    req,
  } as unknown as Parameters<typeof syncProductDimensions>[0])
  assert.equal(createRes, doc)
  assert.equal(dbCalls, 0)

  const unchangedRes = await syncProductDimensions({
    doc,
    previousDoc: { id: 5, name: '۶۰×۱۲۰', width: 60, height: 120, isActive: true },
    operation: 'update',
    req,
  } as unknown as Parameters<typeof syncProductDimensions>[0])
  assert.equal(unchangedRes, doc)
  assert.equal(dbCalls, 0)
})

test('recalculates full_name for connected tile products inside the req transaction and leaves other products untouched', async () => {
  const executed: CapturedQuery[] = []
  const req = createTxReq(async (query) => {
    const flat = flattenSqlQuery(query)
    executed.push(flat)
    if (flat.text.startsWith('SELECT')) {
      return {
        rows: [
          {
            id: 101,
            name: 'کلکته',
            product_type: 'tile',
            color: 'قهوه‌ای تیره',
            glaze: 'polish',
          },
          {
            id: 102,
            name: 'ساده',
            product_type: null,
            color: null,
            glaze: null,
          },
          {
            id: 103,
            name: 'چسب پودری',
            product_type: 'other',
            color: 'سفید',
            glaze: 'matte',
          },
        ],
      }
    }
    return { rows: [] }
  })

  const doc = { id: 5, name: '۶۰×۱۲۰ اسلب', width: 60, height: 120 }
  const previousDoc = { id: 5, name: '۶۰×۱۲۰', width: 60, height: 120 }

  const res = await syncProductDimensions({
    doc,
    previousDoc,
    operation: 'update',
    req,
  } as unknown as Parameters<typeof syncProductDimensions>[0])

  assert.equal(res, doc)
  assert.equal(executed.length, 3)

  assert.match(
    executed[0]!.text,
    /^SELECT id, name, product_type, color, glaze, thickness_mm FROM products WHERE dimension_id = \$1 ORDER BY id ASC FOR UPDATE$/,
  )
  assert.deepEqual(executed[0]!.params, [5])

  assert.match(executed[1]!.text, /^UPDATE products SET width = \$1, height = \$2, full_name = \$3, updated_at = NOW\(\) WHERE id = \$4$/)
  assert.deepEqual(executed[1]!.params, [60, 120, 'کلکته قهوه ای تیره پولیش ۶۰×۱۲۰ اسلب', 101])

  assert.match(executed[2]!.text, /^UPDATE products SET width = \$1, height = \$2, full_name = \$3, updated_at = NOW\(\) WHERE id = \$4$/)
  assert.deepEqual(executed[2]!.params, [60, 120, 'ساده ۶۰×۱۲۰ اسلب', 102])
})

test('updates width, height, and full_name when only width or height changes', async () => {
  const executed: CapturedQuery[] = []
  const req = createTxReq(async (query) => {
    const flat = flattenSqlQuery(query)
    executed.push(flat)
    if (flat.text.startsWith('SELECT')) {
      return {
        rows: [
          {
            id: 201,
            name: 'مرمر',
            product_type: 'tile',
            color: 'سفید',
            glaze: 'matte',
          },
        ],
      }
    }
    return { rows: [] }
  })

  await syncProductDimensions({
    doc: { id: 9, name: '۸۰×۸۰', width: 80, height: 85 },
    previousDoc: { id: 9, name: '۸۰×۸۰', width: 80, height: 80 },
    operation: 'update',
    req,
  } as unknown as Parameters<typeof syncProductDimensions>[0])

  assert.equal(executed.length, 2)
  assert.deepEqual(executed[1]!.params, [80, 85, 'مرمر سفید مات ۸۰×۸۰', 201])
})

test('handles dimensions with no connected products and rejects missing req transaction', async () => {
  const emptyExecuted: CapturedQuery[] = []
  const emptyReq = createTxReq(async (query) => {
    emptyExecuted.push(flattenSqlQuery(query))
    return { rows: [] }
  })

  await syncProductDimensions({
    doc: { id: 12, name: '۳۰×۹۰', width: 30, height: 90 },
    previousDoc: { id: 12, name: '۳۰×۶۰', width: 30, height: 60 },
    operation: 'update',
    req: emptyReq,
  } as unknown as Parameters<typeof syncProductDimensions>[0])

  assert.equal(emptyExecuted.length, 1)

  const noTxReq = createTxReq(async () => ({ rows: [] }), { inTransaction: false })
  await assert.rejects(
    syncProductDimensions({
      doc: { id: 12, name: '۳۰×۹۰', width: 30, height: 90 },
      previousDoc: { id: 12, name: '۳۰×۶۰', width: 30, height: 60 },
      operation: 'update',
      req: noTxReq,
    } as unknown as Parameters<typeof syncProductDimensions>[0]),
    /transaction/i,
  )
})
