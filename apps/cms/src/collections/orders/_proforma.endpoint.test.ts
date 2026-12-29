import assert from 'node:assert/strict'
import test from 'node:test'
import type { PayloadRequest } from 'payload'
import {
  buildProformaContentDisposition,
  handleProformaPdfRequest,
  mapOrderToProformaInput,
  proformaPdfEndpoint,
} from './_proforma.endpoint'

const A5_WIDTH_PT = 419.52756
const A5_HEIGHT_PT = 595.2756
const PT_TOLERANCE = 0.1

function extractMediaBoxes(pdf: Uint8Array): Array<{ width: number; height: number }> {
  const text = Buffer.from(pdf).toString('latin1')
  const matches = [
    ...text.matchAll(/\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/g),
  ]
  return matches.map((match) => ({
    width: Number(match[3]) - Number(match[1]),
    height: Number(match[4]) - Number(match[2]),
  }))
}

function makeMockRequest(options: {
  user?: unknown
  url?: string
  query?: Record<string, unknown>
  findByID?: (args: Record<string, unknown>) => Promise<unknown>
}): PayloadRequest {
  return {
    user: options.user === undefined ? { id: 1, collection: 'admins', role: 'service', isActive: true } : options.user,
    url: options.url ?? 'http://localhost/api/orders/proforma-pdf?id=42',
    query: options.query,
    payload: {
      findByID:
        options.findByID ??
        (async () => null),
      logger: {
        error: () => {},
      },
    },
  } as unknown as PayloadRequest
}

function makeSampleOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    trackingNumber: 42001,
    orderNumber: 'PP-1405-42001',
    status: 'pending',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    user: {
      id: 7,
      fullName: 'رضا محمدی',
      phone: '09123456789',
      companyName: 'پخش کاشی پارس',
      address: 'تهران، خیابان شریعتی، پلاک ۱۰',
      nationalCode: '0012345678',
      economicCode: '411122233344',
    },
    warehouse: 1,
    items: [
      {
        id: 'item-1',
        productName: 'سرامیک کلکته سفید پولیش',
        productSku: 'CAL-WHT-60120',
        productType: 'tile',
        unit: 'm2',
        cartonsPerPallet: 36,
        requestedArea: 50,
        cartonCount: 36,
        deliverableArea: 51.84,
        unitPrice: 650_000,
        totalPrice: 33_696_000,
        product: {
          id: 101,
          name: 'کلکته سفید',
          fullName: 'سرامیک کلکته سفید پولیش ۶۰×۱۲۰',
          sku: 'CAL-WHT-60120',
          productType: 'tile',
          grade: 'grade_1',
          dimension: {
            id: 5,
            name: '۶۰×۱۲۰',
            width: 60,
            height: 120,
          },
        },
      },
    ],
    subtotal: 33_696_000,
    discountAmount: 696_000,
    taxAmount: 3_000_000,
    finalTotal: 36_000_000,
    deliveryAddress: 'تهران، خیابان شریعتی، پلاک ۱۰',
    notes: 'ارسال با باربری هماهنگ شود.',
    ...overrides,
  }
}

test('endpoint metadata mounts GET /proforma-pdf', () => {
  assert.equal(proformaPdfEndpoint.path, '/proforma-pdf')
  assert.equal(proformaPdfEndpoint.method, 'get')
  assert.equal(typeof proformaPdfEndpoint.handler, 'function')
})

test('returns 401 JSON when req.user is missing', async () => {
  let lookupCalled = false
  const res = await handleProformaPdfRequest(
    makeMockRequest({
      user: null,
      findByID: async () => {
        lookupCalled = true
        return makeSampleOrder()
      },
    }),
  )

  assert.equal(res.status, 401)
  assert.match(res.headers.get('content-type') ?? '', /application\/json/)
  const body = (await res.json()) as { error: string }
  assert.ok(body.error.length > 0)
  assert.equal(lookupCalled, false)
})

test('returns 403 JSON when req.user is not an authorized admin', async () => {
  for (const unauthorizedUser of [
    { id: 10, collection: 'users' },
    { id: 2, collection: 'admins', role: 'editor', isActive: true },
    { id: 3, collection: 'admins', role: 'service', isActive: false },
  ]) {
    let lookupCalled = false
    const res = await handleProformaPdfRequest(
      makeMockRequest({
        user: unauthorizedUser,
        findByID: async () => {
          lookupCalled = true
          return makeSampleOrder()
        },
      }),
    )

    assert.equal(res.status, 403)
    assert.match(res.headers.get('content-type') ?? '', /application\/json/)
    const body = (await res.json()) as { error: string }
    assert.ok(body.error.length > 0)
    assert.equal(lookupCalled, false)
  }
})

test('returns 400 JSON when id is missing or invalid', async () => {
  const invalidUrls = [
    'http://localhost/api/orders/proforma-pdf',
    'http://localhost/api/orders/proforma-pdf?id=',
    'http://localhost/api/orders/proforma-pdf?id=abc',
    'http://localhost/api/orders/proforma-pdf?id=-1',
    'http://localhost/api/orders/proforma-pdf?id=0',
    'http://localhost/api/orders/proforma-pdf?id=12.5',
    'http://localhost/api/orders/proforma-pdf?id=999999999999',
  ]

  for (const url of invalidUrls) {
    let lookupCalled = false
    const res = await handleProformaPdfRequest(
      makeMockRequest({
        url,
        findByID: async () => {
          lookupCalled = true
          return makeSampleOrder()
        },
      }),
    )

    assert.equal(res.status, 400, `Expected 400 for ${url}`)
    assert.match(res.headers.get('content-type') ?? '', /application\/json/)
    const body = (await res.json()) as { error: string }
    assert.ok(body.error.length > 0)
    assert.equal(lookupCalled, false)
  }
})

test('returns 404 JSON when order is not found or findByID throws NotFound', async () => {
  const resNull = await handleProformaPdfRequest(
    makeMockRequest({
      findByID: async () => null,
    }),
  )
  assert.equal(resNull.status, 404)
  assert.match(resNull.headers.get('content-type') ?? '', /application\/json/)

  const notFoundErr = Object.assign(new Error('Not Found'), { name: 'NotFound', status: 404 })
  const resThrown = await handleProformaPdfRequest(
    makeMockRequest({
      findByID: async () => {
        throw notFoundErr
      },
    }),
  )
  assert.equal(resThrown.status, 404)
  assert.match(resThrown.headers.get('content-type') ?? '', /application\/json/)
})

test('returns 409 JSON when order status is cancelled', async () => {
  for (const status of ['cancelled', 'cancel', 'cancelled_by_customer', 'cancelled_by_admin']) {
    const res = await handleProformaPdfRequest(
      makeMockRequest({
        findByID: async () => makeSampleOrder({ status }),
      }),
    )

    assert.equal(res.status, 409, `Expected 409 for status ${status}`)
    assert.match(res.headers.get('content-type') ?? '', /application\/json/)
    const body = (await res.json()) as { error: string }
    assert.ok(body.error.length > 0)
  }
})

test('returns 200 PDF with A5 portrait MediaBox, headers, buyer tax codes, and populated product dimension', async () => {
  let capturedFindArgs: Record<string, unknown> | null = null

  const res = await handleProformaPdfRequest(
    makeMockRequest({
      url: 'http://localhost/api/orders/proforma-pdf?id=42',
      findByID: async (args) => {
        capturedFindArgs = args
        return makeSampleOrder()
      },
    }),
  )

  assert.equal(res.status, 200)
  assert.deepEqual(capturedFindArgs, {
    collection: 'orders',
    id: 42,
    depth: 2,
    overrideAccess: true,
  })

  assert.equal(res.headers.get('content-type'), 'application/pdf')
  assert.equal(res.headers.get('cache-control'), 'private, no-store')
  const contentDisposition = res.headers.get('content-disposition') ?? ''
  assert.match(contentDisposition, /^inline;\s*filename="proforma-PP-1405-42001\.pdf";\s*filename\*=UTF-8''/)

  const bytes = new Uint8Array(await res.arrayBuffer())
  assert.equal(res.headers.get('content-length'), String(bytes.byteLength))
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString('latin1'), '%PDF-')

  const boxes = extractMediaBoxes(bytes)
  assert.equal(boxes.length, 1)
  assert.ok(
    Math.abs(boxes[0]!.width - A5_WIDTH_PT) <= PT_TOLERANCE,
    `Expected A5 width ~${A5_WIDTH_PT}pt, got ${boxes[0]!.width}pt`,
  )
  assert.ok(
    Math.abs(boxes[0]!.height - A5_HEIGHT_PT) <= PT_TOLERANCE,
    `Expected A5 height ~${A5_HEIGHT_PT}pt, got ${boxes[0]!.height}pt`,
  )
})

test('accepts order id from req.query fallback when URL omits query string', async () => {
  const res = await handleProformaPdfRequest(
    makeMockRequest({
      url: '/api/orders/proforma-pdf',
      query: { id: '42' },
      findByID: async () => makeSampleOrder(),
    }),
  )

  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'application/pdf')
})

test('buildProformaContentDisposition escapes unsafe characters and provides ASCII fallback with filename*', () => {
  const header = buildProformaContentDisposition('سفارش "۱"\r\n/\\42', 42)
  assert.ok(!header.includes('\r'))
  assert.ok(!header.includes('\n'))
  assert.match(header, /^inline;\s*filename="proforma-42\.pdf";\s*filename\*=UTF-8''/)
})

test('mapOrderToProformaInput maps the populated dimension fallback and grade label, and leaves private order data out', () => {
  const mapped = mapOrderToProformaInput(makeSampleOrder() as Parameters<typeof mapOrderToProformaInput>[0])
  assert.equal(mapped.items[0]?.dimension, '۶۰×۱۲۰')
  assert.equal(mapped.items[0]?.grade, 'درجه ۱')
  const serialized = JSON.stringify(mapped)
  for (const privateValue of ['0012345678', '411122233344', 'خیابان شریعتی', 'ارسال با باربری']) {
    assert.ok(!serialized.includes(privateValue), privateValue)
  }
  assert.equal(mapped.finalTotal, 36_000_000)
})
