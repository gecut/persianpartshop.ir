import path from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { prettyJSON } from 'hono/pretty-json'
import { trimTrailingSlash } from 'hono/trailing-slash'
import { jwt } from 'hono/jwt'
import { startOfflineSnapshotCleanup } from './routers/offline'
import { handler } from './rpc/handler'
import { createContext } from './rpc/context'
import { JWT_SECRET } from './lib/jwt'
import {
  findAndAuthorizeOrder,
  isOrderCancelled,
  sanitizeProformaFilename,
} from './routers/order.helpers'

const PORT = Number(process.env.PORT) || 5175
const HOSTNAME = process.env.HOST || '0.0.0.0'
const CMS_ORIGIN = process.env.CMS_URL || 'http://localhost:5174'
const CDN_URL = (process.env.CDN_URL || '').replace(/\/+$/, '')

// Canonical Media Storage Directory (Single Source of Truth for Nginx & API)
export const MEDIA_DIR = process.env.MEDIA_DIR
  ? path.resolve(process.env.MEDIA_DIR)
  : path.resolve(import.meta.dir, '../../cms/media')

if (!existsSync(MEDIA_DIR)) {
  try {
    mkdirSync(MEDIA_DIR, { recursive: true })
  } catch (err) {
    console.warn(`[Media Server] Could not create MEDIA_DIR: ${MEDIA_DIR}`, err)
  }
}

const DEFAULT_PROFORMA_UPSTREAM_TIMEOUT_MS = 10_000

export interface ProformaPdfDeps {
  createContext?: typeof createContext
  findAndAuthorizeOrder?: typeof findAndAuthorizeOrder
  fetch?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
  cmsApiUrl?: string
  cmsApiKey?: string
  upstreamTimeoutMs?: number
}

export interface AppDeps {
  proforma?: ProformaPdfDeps
}

export function createProformaPdfHandler(deps: ProformaPdfDeps = {}) {
  const resolveContext = deps.createContext ?? createContext
  const authorizeOrder = deps.findAndAuthorizeOrder ?? findAndAuthorizeOrder
  const fetchFn = deps.fetch ?? fetch
  const upstreamTimeoutMs =
    typeof deps.upstreamTimeoutMs === 'number' &&
    Number.isFinite(deps.upstreamTimeoutMs) &&
    deps.upstreamTimeoutMs > 0
      ? deps.upstreamTimeoutMs
      : DEFAULT_PROFORMA_UPSTREAM_TIMEOUT_MS

  const orderErrors = {
    NOT_FOUND: (options?: { message?: string }) =>
      new HTTPException(404, { message: options?.message || 'سفارش یافت نشد.' }),
    BAD_REQUEST: (options?: { message?: string }) =>
      new HTTPException(400, { message: options?.message || 'شناسه سفارش نامعتبر است.' }),
  }

  return async (c: Context) => {
    const ctx = await resolveContext(c.req.raw)
    if (ctx.authUnavailable) {
      return c.json({ error: 'بررسی حساب موقتاً در دسترس نیست؛ دوباره تلاش کنید.' }, 503)
    }
    if (ctx.isBanned) {
      return c.json({ error: 'حساب کاربری شما توسط مدیریت مسدود شده است.' }, 403)
    }
    if (!ctx.user) {
      return c.json({ error: 'برای دریافت پیش‌فاکتور ابتدا وارد حساب کاربری خود شوید.' }, 401)
    }

    const rawId = c.req.param('id')
    if (!rawId || !/^[1-9]\d*$/.test(rawId)) {
      return c.json({ error: 'شناسه سفارش نامعتبر است.' }, 400)
    }
    const orderId = Number(rawId)
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return c.json({ error: 'شناسه سفارش نامعتبر است.' }, 400)
    }

    let order
    try {
      order = await authorizeOrder(orderId, ctx.user, 0, orderErrors)
    } catch (err) {
      if (err instanceof HTTPException) {
        return c.json({ error: err.message }, err.status)
      }
      console.error('[Proforma Order Lookup Error]:', err)
      return c.json({ error: 'خطا در بررسی اطلاعات سفارش.' }, 502)
    }

    if (isOrderCancelled(order.status)) {
      return c.json({ error: 'امکان صدور پیش‌فاکتور برای سفارش لغوشده وجود ندارد.' }, 409)
    }

    const cmsApiBase = (
      deps.cmsApiUrl ??
      process.env.CMS_API_URL ??
      `${(process.env.CMS_URL || 'http://localhost:5174').replace(/\/+$/, '')}/api`
    ).replace(/\/+$/, '')
    const cmsApiKey =
      deps.cmsApiKey ??
      (process.env.CMS_API_KEY ||
        (process.env.NODE_ENV === 'production' ? '' : 'persianpart_dev_api_key_2026'))

    if (!cmsApiKey) {
      console.error('[Proforma PDF Config Error]: CMS_API_KEY is missing')
      return c.json({ error: 'سرویس صدور پیش‌فاکتور پیکربندی نشده است.' }, 503)
    }

    const targetUrl = `${cmsApiBase}/orders/proforma-pdf?id=${encodeURIComponent(String(order.id))}`
    const callerSignal = c.req.raw.signal
    const timeoutController = new AbortController()
    const timeoutId = setTimeout(
      () => timeoutController.abort(new DOMException('Proforma PDF upstream request timed out', 'TimeoutError')),
      upstreamTimeoutMs
    )
    const upstreamSignal = callerSignal
      ? AbortSignal.any([callerSignal, timeoutController.signal])
      : timeoutController.signal

    let pdfBytes: Uint8Array
    try {
      let upstreamResponse: Response
      try {
        upstreamResponse = await fetchFn(targetUrl, {
          method: 'GET',
          signal: upstreamSignal,
          headers: {
            Accept: 'application/pdf',
            Authorization: `admins API-Key ${cmsApiKey}`,
          },
        })
      } catch {
        if (timeoutController.signal.aborted && !callerSignal?.aborted) {
          console.error(`[Proforma PDF Upstream Timeout]: exceeded ${upstreamTimeoutMs}ms`)
          return c.json({ error: 'زمان انتظار برای دریافت فایل پیش‌فاکتور به پایان رسید.' }, 504)
        }
        return c.json({ error: 'ارتباط با سرویس صدور پیش‌فاکتور برقرار نشد.' }, 502)
      }

      if (!upstreamResponse.ok) {
        if (upstreamResponse.status === 409) {
          return c.json({ error: 'امکان صدور پیش‌فاکتور برای سفارش لغوشده وجود ندارد.' }, 409)
        }
        if (upstreamResponse.status === 404) {
          return c.json({ error: 'سفارش یافت نشد.' }, 404)
        }
        console.error('[Proforma PDF Upstream Error]:', upstreamResponse.status)
        return c.json({ error: 'خطا در تولید فایل پیش‌فاکتور.' }, 502)
      }

      const contentType = upstreamResponse.headers.get('content-type')?.toLowerCase() ?? ''
      if (
        contentType &&
        !contentType.includes('application/pdf') &&
        !contentType.includes('application/octet-stream')
      ) {
        console.error('[Proforma PDF Invalid Content-Type]:', contentType)
        return c.json({ error: 'پاسخ نامعتبر از سرویس صدور پیش‌فاکتور دریافت شد.' }, 502)
      }

      try {
        pdfBytes = new Uint8Array(await upstreamResponse.arrayBuffer())
      } catch {
        if (timeoutController.signal.aborted && !callerSignal?.aborted) {
          console.error(`[Proforma PDF Upstream Timeout]: body read exceeded ${upstreamTimeoutMs}ms`)
          return c.json({ error: 'زمان انتظار برای دریافت فایل پیش‌فاکتور به پایان رسید.' }, 504)
        }
        return c.json({ error: 'ارتباط با سرویس صدور پیش‌فاکتور برقرار نشد.' }, 502)
      }
    } finally {
      clearTimeout(timeoutId)
    }

    const hasPdfMagic =
      pdfBytes.length >= 5 &&
      pdfBytes[0] === 0x25 &&
      pdfBytes[1] === 0x50 &&
      pdfBytes[2] === 0x44 &&
      pdfBytes[3] === 0x46 &&
      pdfBytes[4] === 0x2d

    if (!hasPdfMagic) {
      console.error('[Proforma PDF Invalid Payload]: missing %PDF- header')
      return c.json({ error: 'فایل دریافتی پیش‌فاکتور معتبر نیست.' }, 502)
    }

    const safeFilename = sanitizeProformaFilename(
      order.orderNumber ?? order.trackingNumber,
      order.id
    )

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${safeFilename}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
}

export function createApp(deps: AppDeps = {}) {
  // Initialize Hono Application
  const app = new Hono()

  // Global Middlewares (Logger, Formatting, CORS)
  app.use('*', logger())
  app.use('*', prettyJSON())
  app.use(trimTrailingSlash())
  app.use(
    '*',
    cors({
      origin: (origin) => origin || '*',
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      exposeHeaders: ['Content-Disposition'],
      credentials: true,
      maxAge: 86400,
    })
  )

  // 1. Health Checks
  const healthHandler = (c: Context) => {
    return c.json({
      status: 'ok',
      framework: 'hono',
      runtime: 'bun',
      version: Bun.version,
      port: PORT,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    })
  }

  app.get('/health', healthHandler)
  app.get('/api/health', healthHandler)

  // 2. Built-in Hono JWT Protected Endpoints
  app.use(
    '/api/auth/me',
    jwt({
      secret: JWT_SECRET,
      alg: 'HS256',
    })
  )

  const mediaAuthMiddleware = jwt({
    secret: JWT_SECRET,
    alg: 'HS256',
  })

  app.use('/api/media/upload', mediaAuthMiddleware)
  app.use('/api/upload', mediaAuthMiddleware)

  app.get('/api/auth/me', (c) => {
    const payload = c.get('jwtPayload')
    return c.json({
      status: 'authenticated',
      user: payload,
    })
  })

  // 3. Media Upload Endpoint Handler (Uploads to Payload CMS media collection)
  const handleMediaUpload = async (c: Context) => {
    try {
      const formData = await c.req.parseBody()
      const rawFile = formData['file'] || formData['image'] || formData['media']
      if (!rawFile || !(rawFile instanceof File)) {
        return c.json({ error: 'فایل معتبری برای آپلود ارسال نشده است (پارامتر file).' }, 400)
      }
      const file = rawFile

      const MAX_FILE_SIZE = 15 * 1024 * 1024 // 15MB
      if (file.size > MAX_FILE_SIZE) {
        return c.json({ error: 'حجم فایل بیش از حد مجاز است (حداکثر ۱۵ مگابایت).' }, 400)
      }

      // Sanitize extension and filename
      const ext = path.extname(file.name).toLowerCase()
      const safeExts = ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif', '.avif', '.pdf']
      if (!safeExts.includes(ext)) {
        return c.json({ error: `فرمت فایل مجاز نیست. فرمت‌های مجاز: ${safeExts.join(', ')}` }, 400)
      }

      const cmsUrl = process.env.CMS_URL || 'http://localhost:5174'
      const cmsApiKey = process.env.CMS_API_KEY || 'persianpart_dev_api_key_2026'

      const cmsFormData = new FormData()
      const alt = (formData['alt'] as string) || (formData['title'] as string) || file.name || 'document'
      cmsFormData.append('file', file)
      cmsFormData.append('alt', alt)
      cmsFormData.append('_payload', JSON.stringify({ alt }))

      const cmsResponse = await fetch(`${cmsUrl}/api/media`, {
        method: 'POST',
        headers: {
          Authorization: `admins API-Key ${cmsApiKey}`,
        },
        body: cmsFormData,
      })

      if (!cmsResponse.ok) {
        const errText = await cmsResponse.text()
        console.error('[CMS Media Upload Error]:', cmsResponse.status, errText)
        return c.json({ error: 'خطا در بارگذاری فایل در سامانه رسانه‌ها' }, 500)
      }

      const result: any = await cmsResponse.json()
      const doc = result.doc || result

      return c.json({
        success: true,
        id: doc.id,
        filename: doc.filename,
        url: doc.url,
        size: doc.filesize || file.size,
        mimeType: doc.mimeType || file.type,
      }, 201)
    } catch (err) {
      console.error('[Media Upload Error]:', err)
      return c.json({ error: 'خطا در ذخیره‌سازی فایل روی سرور' }, 500)
    }
  }

  app.post('/api/media/upload', handleMediaUpload)
  app.post('/api/media', mediaAuthMiddleware, handleMediaUpload)
  app.post('/api/upload', handleMediaUpload)

  // 4. Media Server (Fallback when Nginx is bypassed in local dev)
  app.get('/api/media/*', async (c) => {
    const segments = c.req.path.split('/').filter(Boolean)
    const rawFilename = segments[segments.length - 1]
    if (!rawFilename) {
      return c.text('Bad Request', 400)
    }

    // Prevent path traversal attacks
    const filename = path.basename(decodeURIComponent(rawFilename))
    const filePath = path.join(MEDIA_DIR, filename)
    const file = Bun.file(filePath)

    if (await file.exists()) {
      return new Response(file, {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Access-Control-Allow-Origin': '*',
          'Content-Type': file.type || 'application/octet-stream',
        },
      })
    }

    // Fallback for static image assets in web/public
    const webPublicFallback = path.resolve(import.meta.dir, '../../web/public/assets/images', filename)
    const fallbackFile = Bun.file(webPublicFallback)
    if (await fallbackFile.exists()) {
      return new Response(fallbackFile, {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Access-Control-Allow-Origin': '*',
          'Content-Type': fallbackFile.type || 'application/octet-stream',
        },
      })
    }

    return c.text('File Not Found', 404)
  })

  // 5. Authenticated Proforma PDF Proxy (/api/orders/:id/proforma.pdf)
  app.get('/api/orders/:id/proforma.pdf', createProformaPdfHandler(deps.proforma))

  // 6. oRPC Server Integration (/api/rpc/*)
  const rpcHandler = async (c: Context) => {
    const { matched, response } = await handler.handle(c.req.raw, {
      prefix: '/api/rpc',
      context: async () => createContext(c.req.raw),
    })

    if (matched && response) {
      if (c.req.path.startsWith('/api/rpc/offline/') || c.req.path === '/api/rpc/catalog/syncPage' || c.req.path === '/api/rpc/auth/session') {
        response.headers.set('Cache-Control', 'private, no-store')
      }
      return response
    }

    return c.json({ error: 'Procedure Not Found' }, 404)
  }

  app.all('/api/rpc', rpcHandler)
  app.all('/api/rpc/*', rpcHandler)

  // 7. OpenAPI Forward Proxy to CMS (/api/openapi/*)
  const openApiHandler = async (c: Context) => {
    const url = new URL(c.req.url)
    const targetUrl = new URL(url.pathname + url.search, CMS_ORIGIN)
    const forwardHeaders = new Headers(c.req.raw.headers)
    forwardHeaders.set('host', targetUrl.host)

    try {
      return await fetch(targetUrl.toString(), {
        method: c.req.method,
        headers: forwardHeaders,
        body:
          c.req.method !== 'GET' && c.req.method !== 'HEAD'
            ? await c.req.raw.arrayBuffer()
            : undefined,
      })
    } catch {
      return c.json({ error: 'OpenAPI not configured or CMS offline' }, 502)
    }
  }

  app.all('/api/openapi', openApiHandler)
  app.all('/api/openapi/*', openApiHandler)

  // 8. Global Error & 404 Handlers
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json(
        {
          error: err.message || 'Unauthorized',
          status: err.status,
        },
        err.status
      )
    }
    console.error('[Hono Server Error]:', err)
    return c.json(
      {
        error: 'Internal Server Error',
        message: err instanceof Error ? err.message : 'Unknown error',
      },
      500
    )
  })

  app.notFound((c) => {
    return c.json({ error: 'Route Not Found', path: c.req.path }, 404)
  })

  return app
}

export const app = createApp()

if (import.meta.main) {
  console.log(
    `🚀 PersianPart API running on http://${HOSTNAME === '0.0.0.0' ? 'localhost' : HOSTNAME}:${PORT} (Hono + Bun v${Bun.version})`
  )
  startOfflineSnapshotCleanup()
}

// Export for Bun's native HTTP server
export default {
  port: PORT,
  hostname: HOSTNAME,
  fetch: app.fetch,
}
