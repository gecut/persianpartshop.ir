import { APIError, type PayloadRequest } from 'payload'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { initTransaction, commitTransaction, killTransaction, type Endpoint } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { StockImportPreviewInputSchema, StockImportApplyInputSchema, StockImportSnapshotSchema, type StockImportPreview, type StockImportRow } from '@persianpart/contract'
import { manageWarehouses } from '../warehouses/warehouses.collection'
import { getReadDb, getTransactionDb } from '../../lib/transaction'
import { computeMissingRows } from './_missing-rows'
import { replaceWarehouseStock } from './_stock-operations'
import { parseImportCsv } from './_import-csv'
import { summarizeImport } from './_import-summary'
import { enqueueSms } from '../../modules/sms/queue-service'
import { SMS_TEMPLATES } from '../../modules/sms/constants'

const message = (error: unknown, fallback: string): string => error instanceof Error && (error.constructor === Error || (error instanceof APIError && error.isPublic)) && /[\u0600-\u06ff]/.test(error.message) ? error.message : fallback
const sign = (req: PayloadRequest, text: string) => createHmac('sha256', req.payload.secret).update(text).digest('hex')
const productDisplayName = (product: { name: string; fullName?: string | null }): string => product.fullName || product.name

export async function previewStockImport(req: PayloadRequest, readInput: () => unknown | Promise<unknown>) {
  if (!await manageWarehouses({ req })) return Response.json({ error: 'دسترسی مجاز نیست.' }, { status: 403 })
  try {
    return Response.json(await getStockImportPreview(req, await readInput()))
  } catch (error) {
    return Response.json({ error: message(error, 'فایل یا انبار معتبر نیست؛ ورودی‌ها را بررسی کنید.') }, { status: 400 })
  }
}

export async function getStockImportPreview(req: PayloadRequest, inputData: unknown): Promise<StockImportPreview> {
  if (!await manageWarehouses({ req })) throw new APIError('دسترسی مجاز نیست.', 403)
  const input = StockImportPreviewInputSchema.parse(inputData)
  if (input.mode !== 'price') {
    const warehouse = await req.payload.findByID({ collection: 'warehouses', id: input.warehouseId!, depth: 0, req, overrideAccess: false })
    if (!warehouse.isActive || warehouse.stockMode !== 'exact') throw new Error('انبار قطعی فعال نیست.')
  }
  const parsed = parseImportCsv(input.csv, input.mode)
  const fileSkus = new Set<string>()
  for (const row of parsed.rows) if (row.sku) fileSkus.add(row.sku)
  for (const err of parsed.errors) if (err.sku) fileSkus.add(err.sku)
  const products = parsed.rows.length ? await req.payload.find({ collection: 'products', where: { sku: { in: parsed.rows.map(row => row.sku) } }, pagination: false, depth: 0, req, overrideAccess: false }) : { docs: [] }
  const bySku = new Map(products.docs.map(product => [product.sku, product]))
  const balances = input.mode !== 'price' && products.docs.length ? await req.payload.find({ collection: 'warehouse-stock', select: { product: true, inventorySqm: true, revision: true }, where: { and: [{ warehouse: { equals: input.warehouseId } }, { product: { in: products.docs.map(doc => doc.id) } }] }, pagination: false, depth: 0, req, overrideAccess: false }) : { docs: [] }
  const byProduct = new Map(balances.docs.map(balance => [typeof balance.product === 'object' ? balance.product.id : balance.product, balance]))
  const rows: StockImportRow[] = []
  for (const record of parsed.rows) {
    const product = bySku.get(record.sku)
    if (!product) { parsed.errors.push({ rowNumber: record.rowNumber, sku: record.sku, message: 'کد کالا در سایت یافت نشد.' }); continue }
    const balance = byProduct.get(product.id)
    rows.push({ ...record, productId: product.id, productUpdatedAt: product.updatedAt, name: productDisplayName(product), revision: balance?.revision ?? null, previousInventory: balance?.inventorySqm ?? null, previousPrice: product.basePricePerSqm ?? null })
  }
  if (input.zeroMissing && input.mode !== 'price') {
    const db = await getReadDb(req)
    const candidates = await db.execute(sql`
      SELECT ws.product_id, ws.inventory_sqm, ws.revision, p.sku, COALESCE(NULLIF(p.full_name, ''), p.name) AS name, p.updated_at
      FROM warehouse_stock ws JOIN products p ON p.id = ws.product_id
      WHERE ws.warehouse_id = ${input.warehouseId} AND ws.inventory_sqm > 0
    `)
    const missing = computeMissingRows({
      fileSkus,
      balances: candidates.rows.map(row => ({
        productId: Number(row.product_id),
        sku: String(row.sku),
        name: String(row.name),
        productUpdatedAt: new Date(String(row.updated_at)).toISOString(),
        inventorySqm: Number(row.inventory_sqm),
        revision: Number(row.revision),
      })),
    })
    for (const item of missing) {
      rows.push({
        rowNumber: 0,
        sku: item.sku,
        name: item.name,
        productId: item.productId,
        productUpdatedAt: item.productUpdatedAt,
        inventorySqm: 0,
        previousInventory: item.inventorySqm,
        revision: item.revision,
        previousPrice: null,
        missingFromFile: true,
      })
    }
  }
  if (rows.length > 2000) throw new Error('تعداد ردیف‌های قابل ثبت بیش از ۲۰۰۰ است؛ فایل را کوچک‌تر کنید.')
  parsed.errors.sort((a, b) => a.rowNumber - b.rowNumber)
  let token: string | null = null
  if (rows.length) {
    const snapshot = StockImportSnapshotSchema.parse({ mode: input.mode, warehouseId: input.mode === 'price' ? undefined : input.warehouseId, actorId: req.user?.id, expiresAt: Date.now() + 15 * 60_000, rows })
    const body = Buffer.from(JSON.stringify(snapshot)).toString('base64url')
    token = `${body}.${sign(req, body)}`
    if (token.length > 1_000_000) throw new Error('حجم پیش‌نمایش بیش از حد مجاز است؛ فایل را به چند بخش تقسیم کنید.')
  }
  return {
    rows,
    errors: parsed.errors,
    total: parsed.total,
    token,
    priceChanges: rows.filter(row => row.basePricePerSqm !== undefined && row.basePricePerSqm !== row.previousPrice).length,
    stockChanges: rows.filter(row => row.inventorySqm !== undefined && row.inventorySqm !== row.previousInventory).length,
    missingCount: rows.filter(row => row.missingFromFile).length,
  }
}

export async function applyStockImport(req: PayloadRequest, readInput: () => unknown | Promise<unknown>) {
  if (!await manageWarehouses({ req })) return Response.json({ error: 'دسترسی مجاز نیست.' }, { status: 403 })
  let started = false
  try {
    const { token } = StockImportApplyInputSchema.parse(await readInput())
    const [body, signature, extra] = token.split('.')
    if (!body || !signature || extra || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(req, body)))) throw new Error('پیش‌نمایش معتبر نیست.')
    const snapshot = StockImportSnapshotSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString()))
    if (snapshot.expiresAt < Date.now() || snapshot.actorId !== req.user?.id) throw new Error('پیش‌نمایش منقضی یا متعلق به کاربر دیگری است.')
    started = await initTransaction(req)
    const db = await getTransactionDb(req)
    let warehouseName: string | null = null
    if (snapshot.warehouseId) {
      const warehouse = await db.execute(sql`SELECT id, name FROM warehouses WHERE id = ${snapshot.warehouseId} AND is_active = true AND stock_mode = 'exact' FOR SHARE`)
      if (warehouse.rows.length !== 1) throw new Error('انبار فعال نیست.')
      warehouseName = String(warehouse.rows[0]?.name ?? `#${snapshot.warehouseId}`)
    }
    for (const row of [...snapshot.rows].sort((a, b) => a.productId - b.productId)) {
      const product = await db.execute(sql`SELECT updated_at FROM products WHERE id = ${row.productId} FOR UPDATE`)
      if (product.rows.length !== 1 || new Date(String(product.rows[0]?.updated_at)).getTime() !== new Date(row.productUpdatedAt).getTime()) throw new Error('اطلاعات کالا تغییر کرده است؛ پیش‌نمایش را دوباره دریافت کنید.')
      if (row.basePricePerSqm !== undefined && row.basePricePerSqm !== row.previousPrice) {
        await req.payload.update({ collection: 'products', id: row.productId, data: { basePricePerSqm: row.basePricePerSqm }, req, overrideAccess: false })
      }
      if (row.inventorySqm !== undefined && snapshot.warehouseId) {
        if (row.revision === null) await req.payload.create({ collection: 'warehouse-stock', data: { warehouse: snapshot.warehouseId, product: row.productId, inventorySqm: row.inventorySqm, revision: 0, isActive: true }, req, overrideAccess: false })
        else await replaceWarehouseStock(req, snapshot.warehouseId, row.productId, row.inventorySqm, row.revision)
      }
    }
    const summary = summarizeImport(snapshot.mode, snapshot.rows, warehouseName)
    const actorName = ('name' in req.user! && req.user!.name ? String(req.user!.name) : '') || ('email' in req.user! && req.user!.email ? String(req.user!.email) : '') || `مدیر #${req.user!.id}`
    await req.payload.create({ collection: 'audit-logs', data: { action: 'other', entity: 'products', target: summary.subject, details: summary.details, admin: Number(req.user!.id), adminName: actorName }, req })
    await notifySuperadmins(req, actorName, summary.subject, summary.changedRows)
    if (started) await commitTransaction(req)
    return Response.json({ updated: snapshot.rows.length })
  } catch (error) {
    if (started) await killTransaction(req)
    return Response.json({ error: message(error, 'اعمال تغییرات ممکن نشد؛ پیش‌نمایش را دوباره دریافت کنید.') }, { status: 409 })
  }
}

// The queue row commits or rolls back with the import itself; the SMS worker sends it afterwards.
async function notifySuperadmins(req: PayloadRequest, actorName: string, subject: string, changedRows: number) {
  const superadmins = await req.payload.find({ collection: 'admins', where: { and: [{ role: { equals: 'superadmin' } }, { isActive: { not_equals: false } }, { phone: { exists: true } }, { id: { not_equals: req.user!.id } }] }, select: { phone: true }, pagination: false, depth: 0, req, overrideAccess: true })
  for (const admin of superadmins.docs) {
    if (!admin.phone) continue
    await enqueueSms(req.payload, { receptor: admin.phone, template: SMS_TEMPLATES.ADMIN_STOCK_IMPORT, tokens: { token: String(changedRows), token10: actorName, token20: subject }, req })
  }
}

export async function exportPrices(req: PayloadRequest, mode: string, page: number, limit = 1000) {
  if (!await manageWarehouses({ req })) return Response.json({ error: 'دسترسی مجاز نیست.' }, { status: 403 })
  if (mode !== 'price') return Response.json({ error: 'نوع خروجی معتبر نیست.' }, { status: 400 })
  if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000) return Response.json({ error: 'شماره صفحه معتبر نیست.' }, { status: 400 })
  const escape = (text: string) => `"${text.replaceAll('"', '""')}"`
  const result = await req.payload.find({ collection: 'products', select: { sku: true, basePricePerSqm: true }, limit, page, sort: 'id', depth: 0, req, overrideAccess: false })
  const rows = result.docs.map(doc => `${escape(doc.sku)},${doc.basePricePerSqm ?? 0}`)
  return new Response(['sku,basePricePerSqm', ...rows].join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="price-export.csv"` } })
}

export const stockImportEndpoints: Endpoint[] = [
  { path: '/preview', method: 'post', handler: req => previewStockImport(req, () => req.json?.()) },
  { path: '/apply', method: 'post', handler: req => applyStockImport(req, () => req.json?.()) },
  { path: '/export', method: 'get', handler: req => {
    const params = new URL(req.url!).searchParams
    return exportPrices(req, params.get('mode') ?? 'price', Number(params.get('page') ?? 1))
  } },
]
