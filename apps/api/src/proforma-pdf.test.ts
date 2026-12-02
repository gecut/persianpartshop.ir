import { describe, expect, test } from 'bun:test'
import { createApp } from './server'
import {
  assertOrderAccess,
  isOrderCancelled,
  sanitizeProformaFilename,
} from './routers/order.helpers'
import type { Context } from './rpc/context'
import type { Order } from '@persianpart/cms/types'

const SAMPLE_PDF_BYTES = new Uint8Array([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3,
])

function makeContext(
  req: Request,
  overrides: Partial<Context> = {}
): Context {
  return {
    user: {
      id: 10,
      phone: '09120000000',
      fullName: 'کاربر تست',
      role: 'customer',
    },
    jwtPayload: null,
    req,
    ...overrides,
  }
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 42,
    trackingNumber: 42001,
    orderNumber: 'ORD-2026-001',
    user: 10,
    warehouse: 1,
    status: 'pending',
    items: [],
    subtotal: 100000,
    finalTotal: 100000,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  } as Order
}

describe('GET /api/orders/:id/proforma.pdf', () => {
  test('returns 401 when request is unauthenticated', async () => {
    let orderLookupCalled = false
    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req, { user: null }),
        findAndAuthorizeOrder: async () => {
          orderLookupCalled = true
          return makeOrder()
        },
        fetch: async () => {
          throw new Error('upstream fetch should not be called')
        },
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })

    const res = await app.request('/api/orders/42/proforma.pdf')
    expect(res.status).toBe(401)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = (await res.json()) as { error: string }
    expect(body.error).toBeTruthy()
    expect(orderLookupCalled).toBe(false)
  })

  test('returns 403 when account is banned and 503 when auth service is unavailable', async () => {
    const bannedApp = createApp({
      proforma: {
        createContext: async (req) => makeContext(req, { user: null, isBanned: true }),
      },
    })
    const bannedRes = await bannedApp.request('/api/orders/42/proforma.pdf')
    expect(bannedRes.status).toBe(403)

    const unavailableApp = createApp({
      proforma: {
        createContext: async (req) => makeContext(req, { user: null, authUnavailable: true }),
      },
    })
    const unavailableRes = await unavailableApp.request('/api/orders/42/proforma.pdf')
    expect(unavailableRes.status).toBe(503)
  })

  test('returns 400 for non-positive or non-numeric order IDs', async () => {
    let lookupCalled = false
    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => {
          lookupCalled = true
          return makeOrder()
        },
      },
    })

    for (const invalidId of ['abc', '0', '-5', '12.5']) {
      const res = await app.request(`/api/orders/${invalidId}/proforma.pdf`)
      expect(res.status).toBe(400)
    }
    expect(lookupCalled).toBe(false)
  })

  test('returns 404 when order does not exist or belongs to another user', async () => {
    let upstreamCalled = false
    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async (rawId, user, _depth, errors) => {
          // Simulates an order owned by user 999 while authenticated user is 10
          const foreignOrder = makeOrder({ id: Number(rawId), user: 999 })
          assertOrderAccess(foreignOrder, user, errors)
          return foreignOrder
        },
        fetch: async () => {
          upstreamCalled = true
          return new Response(SAMPLE_PDF_BYTES, { status: 200 })
        },
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })

    const res = await app.request('/api/orders/42/proforma.pdf')
    expect(res.status).toBe(404)
    const body = (await res.json()) as { error: string }
    expect(body.error).toBeTruthy()
    expect(upstreamCalled).toBe(false)
  })

  test('returns 409 when order status is cancelled without calling upstream CMS', async () => {
    for (const cancelledStatus of ['cancelled', 'cancel', 'cancelled_by_customer', 'cancelled_by_admin']) {
      let upstreamCalled = false
      const app = createApp({
        proforma: {
          createContext: async (req) => makeContext(req),
          findAndAuthorizeOrder: async () => makeOrder({ status: cancelledStatus as Order['status'] }),
          fetch: async () => {
            upstreamCalled = true
            return new Response(SAMPLE_PDF_BYTES, { status: 200 })
          },
          cmsApiUrl: 'http://cms.test/api',
          cmsApiKey: 'test-cms-key',
        },
      })

      const res = await app.request('/api/orders/42/proforma.pdf')
      expect(res.status).toBe(409)
      const body = (await res.json()) as { error: string }
      expect(body.error).toBeTruthy()
      expect(upstreamCalled).toBe(false)
    }
  })

  test('proxies 200 PDF bytes with required headers, auth header, and %PDF- signature', async () => {
    const captured: { url: string; headers?: Headers } = { url: '' }

    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async (rawId, user, _depth, errors) => {
          const order = makeOrder({ id: Number(rawId), orderNumber: 'ORD-2026-001', user: 10 })
          assertOrderAccess(order, user, errors)
          return order
        },
        fetch: async (input, init) => {
          captured.url = String(input)
          captured.headers = new Headers(init?.headers)
          return new Response(SAMPLE_PDF_BYTES, {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          })
        },
        cmsApiUrl: 'http://cms.test/api/',
        cmsApiKey: 'test-cms-key',
      },
    })

    const res = await app.request('/api/orders/42/proforma.pdf')
    expect(res.status).toBe(200)
    expect(captured.url).toBe('http://cms.test/api/orders/proforma-pdf?id=42')
    expect(captured.headers?.get('Authorization')).toBe('admins API-Key test-cms-key')
    expect(captured.headers?.get('Accept')).toBe('application/pdf')

    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toBe('inline; filename="proforma-ORD-2026-001.pdf"')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')

    const bytes = new Uint8Array(await res.arrayBuffer())
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    expect(bytes).toEqual(SAMPLE_PDF_BYTES)
  })

  test('sanitizes Content-Disposition filename to [A-Za-z0-9._-] and falls back when empty', async () => {
    const appWithUnsafeName = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () =>
          makeOrder({
            id: 42,
            orderNumber: 'ORD "evil"\r\n/..\\<tag>99',
          }),
        fetch: async () =>
          new Response(SAMPLE_PDF_BYTES, {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })

    const res1 = await appWithUnsafeName.request('/api/orders/42/proforma.pdf')
    expect(res1.status).toBe(200)
    const cd1 = res1.headers.get('content-disposition')
    expect(cd1).toBe('inline; filename="proforma-ORDevil..tag99.pdf"')

    const appWithNonAsciiName = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () =>
          makeOrder({
            id: 77,
            orderNumber: 'سفارش-۱',
          }),
        fetch: async () =>
          new Response(SAMPLE_PDF_BYTES, {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })

    const res2 = await appWithNonAsciiName.request('/api/orders/77/proforma.pdf')
    expect(res2.status).toBe(200)
    expect(res2.headers.get('content-disposition')).toBe('inline; filename="proforma-77.pdf"')
  })

  test('forwards upstream 409 and 404 statuses and maps upstream failures to 502', async () => {
    const app409 = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () => Response.json({ error: 'cancelled' }, { status: 409 }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await app409.request('/api/orders/42/proforma.pdf')).status).toBe(409)

    const app404 = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () => Response.json({ error: 'not found' }, { status: 404 }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await app404.request('/api/orders/42/proforma.pdf')).status).toBe(404)

    const app500 = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () => Response.json({ error: 'boom' }, { status: 500 }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await app500.request('/api/orders/42/proforma.pdf')).status).toBe(502)

    const appNetworkError = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () => {
          throw new Error('ECONNREFUSED')
        },
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await appNetworkError.request('/api/orders/42/proforma.pdf')).status).toBe(502)

    const appBadContentType = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () =>
          new Response('<html>oops</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await appBadContentType.request('/api/orders/42/proforma.pdf')).status).toBe(502)

    const appInvalidMagic = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: async () =>
          new Response('NOT_A_PDF_FILE', {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
      },
    })
    expect((await appInvalidMagic.request('/api/orders/42/proforma.pdf')).status).toBe(502)
  })

  test('aborts stalled upstream fetch after upstreamTimeoutMs and returns 504 JSON quickly', async () => {
    let upstreamAborted = false
    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: (_input, init) =>
          new Promise((_resolve, reject) => {
            const signal = init?.signal
            if (signal?.aborted) {
              upstreamAborted = true
              reject(signal.reason)
              return
            }
            signal?.addEventListener(
              'abort',
              () => {
                upstreamAborted = true
                reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
              },
              { once: true }
            )
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
        upstreamTimeoutMs: 25,
      },
    })

    const startedAt = Date.now()
    const res = await app.request('/api/orders/42/proforma.pdf')
    const elapsedMs = Date.now() - startedAt

    expect(res.status).toBe(504)
    expect(upstreamAborted).toBe(true)
    expect(elapsedMs).toBeLessThan(1000)
    expect(res.headers.get('content-type')).toContain('application/json')
    const body = (await res.json()) as { error: string }
    expect(body.error).toBeTruthy()
  })

  test('propagates caller AbortSignal immediately without waiting for upstream timeout', async () => {
    let upstreamAborted = false
    const callerController = new AbortController()
    const app = createApp({
      proforma: {
        createContext: async (req) => makeContext(req),
        findAndAuthorizeOrder: async () => makeOrder(),
        fetch: (_input, init) =>
          new Promise((_resolve, reject) => {
            const signal = init?.signal
            if (signal?.aborted) {
              upstreamAborted = true
              reject(signal.reason)
              return
            }
            signal?.addEventListener(
              'abort',
              () => {
                upstreamAborted = true
                reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
              },
              { once: true }
            )
          }),
        cmsApiUrl: 'http://cms.test/api',
        cmsApiKey: 'test-cms-key',
        upstreamTimeoutMs: 5000,
      },
    })

    setTimeout(() => callerController.abort(new DOMException('Client closed', 'AbortError')), 15)
    const startedAt = Date.now()
    const res = await app.request('/api/orders/42/proforma.pdf', {
      signal: callerController.signal,
    })
    const elapsedMs = Date.now() - startedAt

    expect(res.status).toBe(502)
    expect(upstreamAborted).toBe(true)
    expect(elapsedMs).toBeLessThan(1000)
  })
})

describe('order.helpers proforma helpers', () => {
  test('isOrderCancelled detects cancelled states', () => {
    expect(isOrderCancelled('cancelled')).toBe(true)
    expect(isOrderCancelled('cancel')).toBe(true)
    expect(isOrderCancelled('cancelled_by_customer')).toBe(true)
    expect(isOrderCancelled('cancelled_by_admin')).toBe(true)
    expect(isOrderCancelled('pending')).toBe(false)
    expect(isOrderCancelled(null)).toBe(false)
  })

  test('sanitizeProformaFilename restricts output characters to [A-Za-z0-9._-]', () => {
    expect(sanitizeProformaFilename('PP-1405_01.a', 12)).toBe('proforma-PP-1405_01.a.pdf')
    expect(sanitizeProformaFilename('---', 88)).toBe('proforma-88.pdf')
    expect(sanitizeProformaFilename(undefined, '---')).toBe('proforma-order.pdf')
  })
})
