import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler'
import { formatUnit } from '../../lib/product-format'
import { tomanToWords } from './toman-words'

export interface ProformaOrderItemInput {
  productName: string
  productType?: 'tile' | 'other' | string | null
  dimension?: string | null
  grade?: string | null
  unit?: string | null
  cartonsPerPallet?: number | null
  cartonCount: number
  deliverableArea: number
  unitPrice: number
  totalPrice: number
}

export interface ProformaBuyerInput {
  fullName: string
  phone?: string | null
  companyName?: string | null
}

export interface ProformaOrderInput {
  orderNumber: string
  createdAt: string | Date
  validUntil?: string | Date | null
  buyer: ProformaBuyerInput
  items: readonly ProformaOrderItemInput[]
  subtotal: number
  discountAmount?: number | null
  taxAmount?: number | null
  finalTotal: number
}

const VIRTUAL_WORKSPACE = '/proforma-virtual'
const EMBLEM_FILE = 'persepolis-emblem.svg'
const ROSETTE_FILE = 'persepolis-rosette.svg'

/** Rows tighten above this count so a long order still ends on its second page. */
const ROOMY_ITEM_LIMIT = 6
const NOTICE = {
  status: 'این پیش‌فاکتور صرفاً جهت اطلاع است و ارزش قانونی ندارد.',
  nextStep: 'برای دریافت حوالهٔ انبار، در ساعات کاری با واحد فروش تماس بگیرید.',
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const
const PROFORMA_VALIDITY_MS = 24 * 3_600_000

const tehranDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Tehran',
})

const tehranTimeFormatter = new Intl.DateTimeFormat('fa-IR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tehran',
})

const quantityFormatter = new Intl.NumberFormat('fa-IR', {
  maximumFractionDigits: 2,
})

let compilerSingleton: NodeCompiler | null = null

function resolveCmsPublicPath(...segments: string[]): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url))
  const candidates = [
    path.resolve(process.cwd(), 'public', ...segments),
    path.resolve(process.cwd(), 'apps/cms/public', ...segments),
    path.resolve(moduleDir, '../../../public', ...segments),
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate
    }
  }

  throw new Error(
    `Missing CMS public asset (${path.join(...segments)}). Searched: ${candidates.join(', ')}`,
  )
}

function getProformaCompiler(): NodeCompiler {
  if (compilerSingleton) {
    return compilerSingleton
  }

  const fontsDir = resolveCmsPublicPath('fonts')

  const compiler = NodeCompiler.create({
    workspace: VIRTUAL_WORKSPACE,
    fontArgs: [{ fontPaths: [fontsDir] }],
  })
  for (const file of [EMBLEM_FILE, ROSETTE_FILE]) {
    const asset = fs.readFileSync(/*turbopackIgnore: true*/ resolveCmsPublicPath('assets', file))
    compiler.mapShadow(`${VIRTUAL_WORKSPACE}/${file}`, asset)
  }

  compilerSingleton = compiler
  return compiler
}

function stripControlChars(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
}

/**
 * Escapes arbitrary untrusted text so it is safe to embed inside Typst markup mode `[...]`.
 */
export function escapeTypstString(value: string): string {
  return stripControlChars(value)
    .replace(/([\\#\[\]$*_"<>@`~=+/\-:;])/g, '\\$1')
    .replace(/\r\n|\r|\n/g, ' ')
}

/**
 * Formats an untrusted string as a Typst string literal `"..."` for rendering via `#t("...")`.
 * Because Typst does not parse markup inside string values, this completely prevents Typst injection.
 */
function toTypstStringLiteral(value: string): string {
  const escaped = stripControlChars(value)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/\t/g, '  ')
  return `"${escaped}"`
}

function tCall(value: string): string {
  return `#t(${toTypstStringLiteral(value)})`
}

function toPersianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
}

function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (char) => String(char.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (char) => String(char.charCodeAt(0) - 0x0660))
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function formatAmount(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0
  return quantityFormatter.format(safe)
}

function formatQuantity(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return quantityFormatter.format(safe)
}

function toValidDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatCartons(count: number, cartonsPerPallet?: number | null): string {
  const safeCount = Number.isFinite(count) && count >= 0 ? Math.round(count) : 0
  if (safeCount === 0) return '۰ کارتن'

  if (
    typeof cartonsPerPallet === 'number' &&
    Number.isSafeInteger(cartonsPerPallet) &&
    cartonsPerPallet >= 1
  ) {
    const pallets = Math.floor(safeCount / cartonsPerPallet)
    const cartons = safeCount % cartonsPerPallet
    const parts: string[] = []
    if (pallets > 0) parts.push(`${toPersianDigits(pallets)} پالت`)
    if (cartons > 0) parts.push(`${toPersianDigits(cartons)} کارتن`)
    if (parts.length > 0) return parts.join(' و ')
  }

  return `${toPersianDigits(safeCount)} کارتن`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeDimensionToken(value: string): string {
  return toAsciiDigits(value)
    .toLowerCase()
    .replace(/(\d)\s*[×✕✖*x]\s*(?=\d)/g, '$1x')
    .replace(/\s+/g, ' ')
    .trim()
}

export function shouldAppendDimension(
  productName: string,
  dimension: string | null | undefined,
): dimension is string {
  const trimmedDimension = normalizeOptionalText(dimension)
  if (!trimmedDimension || trimmedDimension === '—' || trimmedDimension === '-') {
    return false
  }

  const normalizedDimension = normalizeDimensionToken(trimmedDimension)
  if (!normalizedDimension) {
    return false
  }

  const normalizedName = normalizeDimensionToken(productName)
  if (!normalizedName) {
    return true
  }

  const candidates = new Set<string>([normalizedDimension])
  const pairMatch = normalizedDimension.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/)
  if (pairMatch) {
    candidates.add(`${pairMatch[2]}x${pairMatch[1]}`)
  }

  for (const candidate of candidates) {
    const boundaryPattern = new RegExp(`(?:^|\\D)${escapeRegExp(candidate)}(?:\\D|$)`)
    if (boundaryPattern.test(normalizedName)) {
      return false
    }
  }

  return true
}

function buildHeader(orderNumber: string, issuedAt: Date | null): string {
  // Legacy numbers such as PP-1405-1002 do not fit the fact column at full size.
  const numberSize = orderNumber.length > 8 ? '9.4pt' : '13pt'
  return `
#grid(
  columns: (24mm, 1fr),
  rows: 36mm,
  column-gutter: gap,
  block(width: 100%, height: 100%, fill: brand, radius: corner)[
    #align(center + horizon, image("/${EMBLEM_FILE}", height: 28mm))
  ],
  block(width: 100%, height: 100%, fill: tint, radius: corner, inset: (x: 6mm, y: 5.8mm))[
    #grid(
      columns: (1fr, fact-column),
      rows: 100%,
      [
        #text(size: 25pt, weight: 800, fill: brand)[پیش‌فاکتور]
        #v(1fr)
        #text(size: 10.6pt, weight: 700)[بازرگانی زمانیان]
        #v(1.9mm)
        #detail[کاشی پرسپولیس]
      ],
      align(right)[
        #caption[شماره]
        #v(1.7mm)
        #text(size: ${numberSize}, weight: 800, dir: ltr)[${tCall(orderNumber)}]
        #v(1fr)
        #caption[تاریخ صدور]
        #v(1.7mm)
        ${tCall(issuedAt ? tehranDateFormatter.format(issuedAt) : '—')}
      ],
    )
  ],
)
`
}

function buildParties(buyer: ProformaBuyerInput, validUntil: Date | null): string {
  const person = normalizeOptionalText(buyer.fullName) ?? '—'
  const company = normalizeOptionalText(buyer.companyName)
  const phone = normalizeOptionalText(buyer.phone)
  const contact = [
    company ? tCall(person) : null,
    phone ? `#text(dir: ltr)[${tCall(toPersianDigits(phone))}]` : null,
  ].filter((part) => part !== null)

  return `
#block(width: 100%, inset: (x: 6mm, y: 1.4mm))[
  #grid(
    columns: (1fr, fact-column),
    column-gutter: 6mm,
    [
      #caption[خریدار]
      #v(2.1mm)
      #text(size: 10.6pt, weight: 700)[${tCall(company ?? person)}]
      ${contact.length > 0 ? `#v(2.1mm)\n      ${contact.join('#h(8pt)')}` : ''}
    ],
    align(right)[
      #caption[اعتبار قیمت تا]
      #v(2.1mm)
      #text(size: 10.6pt, weight: 700)[${tCall(validUntil ? tehranDateFormatter.format(validUntil) : '—')}]
      ${validUntil ? `#v(2.1mm)\n      ساعت #text(dir: ltr)[${tCall(tehranTimeFormatter.format(validUntil))}]` : ''}
    ],
  )
]
`
}

function buildItemRow(item: ProformaOrderItemInput, nameSize: string): string {
  const name = normalizeOptionalText(item.productName) ?? 'کالا'
  const grade = normalizeOptionalText(item.grade)
  const dimension = shouldAppendDimension(name, item.dimension)
    ? `#h(2pt)#text(dir: ltr)[${tCall(toPersianDigits(item.dimension.trim()))}]`
    : ''
  const secondLine = (value: string) => `#v(1.25mm)#detail[${tCall(value)}]`
  const isOther = item.productType === 'other'

  return [
    `[#text(size: ${nameSize}, weight: 700)[${tCall(name)}${dimension}]${grade && !name.includes(grade) ? secondLine(grade) : ''}]`,
    `[${tCall(formatQuantity(item.deliverableArea))} #detail[${tCall(isOther ? formatUnit(item.unit) : 'مترمربع')}]${isOther ? '' : secondLine(formatCartons(item.cartonCount, item.cartonsPerPallet))}]`,
    `[${tCall(formatAmount(item.unitPrice))}]`,
    `[#text(size: 9.4pt, weight: 700)[${tCall(formatAmount(item.totalPrice))}]]`,
  ].join(', ')
}

function buildItemsTable(items: readonly ProformaOrderItemInput[]): string {
  const isRoomy = items.length <= ROOMY_ITEM_LIMIT
  const rows =
    items.length === 0
      ? 'table.cell(colspan: 4, align: center)[اقلامی برای این سفارش ثبت نشده است.]'
      : items.map((item) => buildItemRow(item, isRoomy ? '9.4pt' : '8.8pt')).join(',\n  ')

  return `
#block(width: 100%, stroke: 0.7pt + brand, radius: corner, inset: (x: 6mm, top: 1.4mm, bottom: 1.2mm))[
#table(
  columns: (1fr, 28mm, 16mm, fact-column),
  align: (start + horizon, right + horizon, right + horizon, right + horizon),
  stroke: (_, y) => (top: if y > 0 { 0.4pt + rgb("#bd7d84") }),
  inset: (x, y) => (
    right: 0mm,
    left: if x == 0 { 2mm } else { 0mm },
    y: if y == 0 { 2.2mm } else { ${isRoomy ? '3.05mm' : '2.05mm'} },
  ),
  table.header(repeat: true, caption[کالا], caption[مقدار], caption[فی], caption[مبلغ (تومان)]),
  ${rows}
)
]
`
}

function buildTotals(order: ProformaOrderInput): string {
  const finite = (value: number | null | undefined, fallback = 0) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback
  const subtotal = finite(order.subtotal)
  const discountAmount = finite(order.discountAmount)
  const taxAmount = finite(order.taxAmount)
  const finalTotal = finite(order.finalTotal, subtotal)

  const adjustments: Array<[label: string, amount: number]> = []
  if (discountAmount > 0) adjustments.push(['تخفیف', discountAmount])
  if (taxAmount > 0) adjustments.push(['مالیات بر ارزش افزوده', taxAmount])
  // Without adjustments the subtotal equals the payable amount.
  if (adjustments.length > 0) adjustments.unshift(['جمع کالاها', subtotal])

  return `
#block(breakable: false, width: 100%, above: gap)[
  ${
    adjustments.length > 0
      ? `#block(width: 100%, inset: (x: 6mm, y: 1mm))[
    #grid(
      columns: (1fr, fact-column),
      align: (start, right),
      row-gutter: 2.6mm,
      ${adjustments.map(([label, amount]) => `[${label}], [${tCall(formatAmount(amount))}]`).join(',\n      ')}
    )
  ]
  #v(gap)`
      : ''
  }
  #block(width: 100%, height: 34mm, fill: brand, radius: corner, clip: true)[
    #place(horizon + left, dx: -21mm, image("/${ROSETTE_FILE}", width: 58mm))
    #block(width: 100%, height: 100%, inset: (x: 6mm, y: 5.4mm))[
      #set text(fill: white, weight: 700)
      مبلغ قابل پرداخت
      #v(1fr)
      #text(size: 28pt, weight: 800)[${tCall(formatAmount(finalTotal))}]#h(6pt)#text(size: 11.8pt)[تومان]
      #v(1fr)
      #block(width: 90mm, text(size: 8.4pt)[${tCall(finalTotal >= 0 ? tomanToWords(finalTotal) : '—')}])
    ]
  ]
]
`
}

export function buildTypstDocument(order: ProformaOrderInput): string {
  const issuedAt = toValidDate(order.createdAt)
  const validUntil =
    toValidDate(order.validUntil) ??
    (issuedAt ? new Date(issuedAt.getTime() + PROFORMA_VALIDITY_MS) : null)
  const orderNumber = toPersianDigits(normalizeOptionalText(order.orderNumber) ?? '—')

  return `
#let fa-digits(n) = str(n).clusters().map(c => "۰۱۲۳۴۵۶۷۸۹".clusters().at(int(c))).join()
#let t(s) = [#s]

// The brand red is dark enough to print as near-black, so mono printers keep it legible.
#let brand = rgb("#8a0f1a")
#let tint = rgb("#faf3f2")
#let corner = 3.6mm
#let gap = 3.4mm
// Number, dates and amounts share one column edge down the page.
#let fact-column = 26mm
#let caption(body) = text(size: 7.6pt, weight: 700, fill: brand, body)
#let detail(body) = text(size: 7.8pt, body)

#set page(
  paper: "a5",
  flipped: false,
  margin: (x: 9.25mm, top: 10.5mm, bottom: 17mm),
  footer-descent: 3mm,
  footer: context {
    let pages = counter(page).final().first()
    set text(size: 7.6pt)
    set par(leading: 0.85em)
    grid(
      columns: (1fr, auto),
      column-gutter: 6mm,
      [#text(weight: 700)[${NOTICE.status}]#linebreak()${NOTICE.nextStep}],
      if pages > 1 [صفحهٔ #fa-digits(counter(page).get().first()) از #fa-digits(pages)],
    )
  },
)

#set text(font: "Vazirmatn", dir: rtl, lang: "fa", size: 9pt, fill: black)
#set par(leading: 0.62em, spacing: 0.8em)
#set block(spacing: 0pt)
#set table.cell(breakable: false)

${buildHeader(orderNumber, issuedAt)}
#v(gap)
${buildParties(order.buyer, validUntil)}
#v(gap)
${buildItemsTable(order.items)}
${buildTotals(order)}
`
}

/**
 * Renders an A5 portrait (148 x 210 mm) proforma PDF via Typst and Vazirmatn fonts.
 */
export async function renderProformaPdf(order: ProformaOrderInput): Promise<Uint8Array> {
  const compiler = getProformaCompiler()
  const mainFileContent = buildTypstDocument(order)

  const compiled = compiler.compile({ mainFileContent })
  if (compiled.hasError() || !compiled.result) {
    const nodeError = compiled.takeError()
    const diagnostics = nodeError ? compiler.fetchDiagnostics(nodeError) : []
    const summary =
      diagnostics.length > 0
        ? diagnostics.map((d) => String(d?.message ?? d)).join('; ')
        : nodeError?.kind ?? 'Unknown Typst compilation error'
    throw new Error(`Typst proforma compilation failed: ${summary}`)
  }

  const pdfBuffer = compiler.pdf(compiled.result)
  compiler.evictCache(10)

  return new Uint8Array(pdfBuffer)
}
