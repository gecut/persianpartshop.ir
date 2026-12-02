import { PRODUCT_GRADE_OPTIONS } from '@persianpart/contract'
import type { Endpoint, PayloadRequest } from 'payload'
import { getAdminUser } from '../../access/roles'
import {
  renderProformaPdf,
  type ProformaBuyerInput,
  type ProformaOrderInput,
  type ProformaOrderItemInput,
} from '../../modules/proforma-pdf/render-proforma'
import type { Dimension, Order, Product, User } from '../../payload-types'

const MAX_PG_INT = 2_147_483_647
const ALLOWED_ROLES = new Set<string>(['superadmin', 'manager', 'support', 'service'])
const CANCELLED_ORDER_STATUSES = new Set<string>([
  'cancel',
  'cancelled',
  'cancelled_by_customer',
  'cancelled_by_admin',
])

type OrderItemWithExtras = Order['items'][number] & {
  dimension?: unknown
  grade?: unknown
}

type OrderWithExtras = Order & {
  totalAmount?: number | null
  customerNotes?: string | null
}

export function parseProformaOrderId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw >= 1 && raw <= MAX_PG_INT ? raw : null
  }
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= MAX_PG_INT ? parsed : null
}

function extractOrderIdFromRequest(req: PayloadRequest): number | null {
  let rawId: unknown
  if (typeof req.url === 'string' && req.url.length > 0) {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.searchParams.has('id')) {
        rawId = url.searchParams.get('id')
      }
    } catch {
      // Fall through to req.query
    }
  }
  if (rawId === undefined && req.query && typeof req.query === 'object') {
    rawId = (req.query as Record<string, unknown>).id
  }
  return parseProformaOrderId(rawId)
}

function resolveProductDimension(
  item: OrderItemWithExtras,
  product: Partial<Product> | null,
  productType: string | null,
): string | null {
  if (typeof item.dimension === 'string' && item.dimension.trim().length > 0) {
    return item.dimension.trim()
  }
  if (productType === 'other' || !product) {
    return null
  }

  const dim: unknown = product.dimension
  if (typeof dim === 'object' && dim !== null) {
    const dimObj = dim as Partial<Dimension>
    if (typeof dimObj.name === 'string' && dimObj.name.trim().length > 0) {
      return dimObj.name.trim()
    }
    if (
      typeof dimObj.width === 'number' &&
      dimObj.width > 0 &&
      typeof dimObj.height === 'number' &&
      dimObj.height > 0
    ) {
      return `${dimObj.width}×${dimObj.height}`
    }
  } else if (typeof dim === 'string' && dim.trim().length > 0) {
    return dim.trim()
  }

  if (
    typeof product.width === 'number' &&
    product.width > 0 &&
    typeof product.height === 'number' &&
    product.height > 0
  ) {
    return `${product.width}×${product.height}`
  }

  return null
}

function resolveGradeLabel(rawGrade: unknown): string | null {
  if (typeof rawGrade !== 'string') return null
  const trimmed = rawGrade.trim()
  if (!trimmed) return null
  return PRODUCT_GRADE_OPTIONS.find((option) => option.value === trimmed)?.label ?? trimmed
}

export function mapOrderToProformaInput(order: OrderWithExtras): ProformaOrderInput {
  const userObj =
    typeof order.user === 'object' && order.user !== null ? (order.user as Partial<User>) : null

  const buyer: ProformaBuyerInput = {
    fullName: userObj?.fullName?.trim() || '—',
    phone: userObj?.phone ?? null,
    companyName: userObj?.companyName ?? null,
    address: userObj?.address ?? null,
    nationalCode: userObj?.nationalCode ?? null,
    economicCode: userObj?.economicCode ?? null,
  }

  const rawItems = Array.isArray(order.items) ? (order.items as OrderItemWithExtras[]) : []
  const items: ProformaOrderItemInput[] = rawItems.map((item) => {
    const productObj =
      typeof item.product === 'object' && item.product !== null
        ? (item.product as Partial<Product>)
        : null

    const productType = item.productType ?? productObj?.productType ?? null
    const productName =
      item.productName?.trim() || productObj?.fullName?.trim() || productObj?.name?.trim() || 'کالا'

    return {
      productName,
      productSku: item.productSku ?? productObj?.sku ?? null,
      productType,
      dimension: resolveProductDimension(item, productObj, productType),
      grade: resolveGradeLabel(item.grade ?? productObj?.grade),
      unit: item.unit ?? productObj?.unit ?? null,
      cartonsPerPallet: item.cartonsPerPallet ?? productObj?.cartonsPerPallet ?? null,
      cartonCount: Number(item.cartonCount) || 0,
      deliverableArea: Number(item.deliverableArea) || 0,
      unitPrice: Number(item.unitPrice) || 0,
      totalPrice: Number(item.totalPrice) || 0,
    }
  })

  const orderNumber =
    order.orderNumber?.trim() ||
    (order.trackingNumber != null ? String(order.trackingNumber) : String(order.id))

  const subtotal = Number(order.subtotal) || 0
  const finalTotal = Number(order.finalTotal ?? order.totalAmount ?? subtotal) || 0

  return {
    orderNumber,
    createdAt: order.createdAt,
    buyer,
    items,
    subtotal,
    discountAmount: order.discountAmount ?? 0,
    taxAmount: order.taxAmount ?? 0,
    finalTotal,
    deliveryAddress: order.deliveryAddress ?? null,
    customerNotes: order.customerNotes ?? order.notes ?? null,
  }
}

export function buildProformaContentDisposition(
  orderNumber: unknown,
  fallbackId: string | number,
): string {
  const raw = String(orderNumber ?? fallbackId ?? 'order').trim()
  const sanitizedAscii = raw.replace(/[^A-Za-z0-9._-]/g, '').replace(/\.{2,}/g, '.')
  const fallbackAscii = String(fallbackId ?? 'order')
    .replace(/[^A-Za-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
  const safeFallback = /[A-Za-z0-9]/.test(fallbackAscii) ? fallbackAscii : 'order'
  const safeAsciiPart = /[A-Za-z0-9]/.test(sanitizedAscii) ? sanitizedAscii : safeFallback
  const asciiFilename = `proforma-${safeAsciiPart}.pdf`

  const sanitizedUtf8 = raw
    .replace(/[\x00-\x1f\x7f"\\/;:*?<>|]+/g, '')
    .replace(/\.{2,}/g, '.')
    .trim()
  const utf8Filename = sanitizedUtf8.length > 0 ? `proforma-${sanitizedUtf8}.pdf` : asciiFilename
  const encodedUtf8 = encodeURIComponent(utf8Filename).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  )

  return `inline; filename="${asciiFilename}"; filename*=UTF-8''${encodedUtf8}`
}

function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  if ('status' in error && (error as { status?: unknown }).status === 404) return true
  if (error instanceof Error) {
    if (error.name === 'NotFound') return true
    if (!('status' in error) && /not\s*found/i.test(error.message)) return true
  }
  return false
}

export async function handleProformaPdfRequest(req: PayloadRequest): Promise<Response> {
  if (!req.user) {
    return Response.json({ error: 'احراز هویت الزامی است.' }, { status: 401 })
  }

  const actor = getAdminUser(req.user)
  if (!actor || !ALLOWED_ROLES.has(actor.role)) {
    return Response.json({ error: 'دسترسی مجاز نیست.' }, { status: 403 })
  }

  const orderId = extractOrderIdFromRequest(req)
  if (orderId === null) {
    return Response.json({ error: 'شناسه سفارش نامعتبر است.' }, { status: 400 })
  }

  let orderDoc: OrderWithExtras | null = null
  try {
    orderDoc = (await req.payload.findByID({
      collection: 'orders',
      id: orderId,
      depth: 2,
      overrideAccess: true,
    })) as OrderWithExtras | null
  } catch (error) {
    if (isNotFoundError(error)) {
      orderDoc = null
    } else {
      req.payload.logger?.error?.({
        msg: 'Proforma order lookup failed',
        orderId,
        error: error instanceof Error ? error.message : 'unknown',
      })
      return Response.json({ error: 'خطا در دریافت اطلاعات سفارش.' }, { status: 500 })
    }
  }

  if (!orderDoc) {
    return Response.json({ error: 'سفارش یافت نشد.' }, { status: 404 })
  }

  if (typeof orderDoc.status === 'string' && CANCELLED_ORDER_STATUSES.has(orderDoc.status)) {
    return Response.json(
      { error: 'سفارش لغو شده فاقد پیش‌فاکتور معتبر است.' },
      { status: 409 },
    )
  }

  try {
    const proformaInput = mapOrderToProformaInput(orderDoc)
    const pdfBytes = await renderProformaPdf(proformaInput)

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdfBytes.byteLength),
        'Content-Disposition': buildProformaContentDisposition(proformaInput.orderNumber, orderId),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    req.payload.logger?.error?.({
      msg: 'Proforma PDF generation failed',
      orderId,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return Response.json({ error: 'خطا در تولید فایل پیش‌فاکتور.' }, { status: 500 })
  }
}

export const proformaPdfEndpoint: Endpoint = {
  path: '/proforma-pdf',
  method: 'get',
  handler: handleProformaPdfRequest,
}
