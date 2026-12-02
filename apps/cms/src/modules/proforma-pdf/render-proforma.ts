import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler'
import { formatUnit } from '../../lib/product-format'
import { tomanToWords } from './toman-words'

export interface ProformaOrderItemInput {
  productName: string
  productSku?: string | null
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
  address?: string | null
  nationalCode?: string | null
  economicCode?: string | null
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
  deliveryAddress?: string | null
  customerNotes?: string | null
}

const VIRTUAL_WORKSPACE = '/proforma-virtual'
const VIRTUAL_LOGO_TYPST_PATH = '/assets/persian-part-logo.png'
const VIRTUAL_LOGO_SHADOW_PATH = `${VIRTUAL_WORKSPACE}${VIRTUAL_LOGO_TYPST_PATH}`

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const
const PROFORMA_VALIDITY_MS = 24 * 3_600_000

const tehranDateTimeFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Tehran',
})

const quantityFormatter = new Intl.NumberFormat('fa-IR', {
  maximumFractionDigits: 2,
})

const numberFormatter = new Intl.NumberFormat('en-US')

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
  const logoPath = resolveCmsPublicPath('assets', 'persian-part-logo.png')
  const logoBuffer = fs.readFileSync(/*turbopackIgnore: true*/ logoPath)

  const compiler = NodeCompiler.create({
    workspace: VIRTUAL_WORKSPACE,
    fontArgs: [{ fontPaths: [fontsDir] }],
  })
  compiler.mapShadow(VIRTUAL_LOGO_SHADOW_PATH, logoBuffer)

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
  return toPersianDigits(numberFormatter.format(safe))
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

function formatJalaliDateTime(date: Date | null): string {
  if (!date) return '—'
  return tehranDateTimeFormatter.format(date).replace(', ', '، ')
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

function formatPackageLabel(item: ProformaOrderItemInput): string {
  if (item.productType === 'other') {
    const safeCount = Number.isFinite(item.cartonCount) ? item.cartonCount : 0
    return `${formatQuantity(safeCount)} ${formatUnit(item.unit)}`
  }
  return formatCartons(item.cartonCount, item.cartonsPerPallet)
}

function formatQuantityLabel(item: ProformaOrderItemInput): string {
  const unitLabel = item.productType === 'other' ? formatUnit(item.unit) : 'مترمربع'
  return `${formatQuantity(item.deliverableArea)} ${unitLabel}`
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

function buildInfoField(label: string, valueTypst: string): string {
  return `
    [#box[
      #text(fill: rgb("#6b7280"), size: 7pt)[${label} ]
      #text(weight: "bold", fill: rgb("#111827"), size: 7.5pt)[${valueTypst}]
    ]]
  `
}

function buildBuyerCard(order: ProformaOrderInput): string {
  const buyerName = normalizeOptionalText(order.buyer.fullName) ?? '—'
  const buyerPhone = normalizeOptionalText(order.buyer.phone)
  const companyName = normalizeOptionalText(order.buyer.companyName)
  const nationalCode = normalizeOptionalText(order.buyer.nationalCode)
  const economicCode = normalizeOptionalText(order.buyer.economicCode)
  const buyerAddress = normalizeOptionalText(order.buyer.address)
  const deliveryAddress = normalizeOptionalText(order.deliveryAddress)

  const fields: string[] = [
    buildInfoField('نام:', tCall(buyerName)),
    buildInfoField(
      'همراه:',
      buyerPhone ? `#text(dir: ltr)[${tCall(toPersianDigits(buyerPhone))}]` : '[—]',
    ),
  ]

  if (companyName) {
    fields.push(buildInfoField('شرکت / فروشگاه:', tCall(companyName)))
  }
  if (nationalCode) {
    fields.push(
      buildInfoField(
        'کد ملی:',
        `#text(dir: ltr)[${tCall(toPersianDigits(nationalCode))}]`,
      ),
    )
  }
  if (economicCode) {
    fields.push(
      buildInfoField(
        'کد اقتصادی:',
        `#text(dir: ltr)[${tCall(toPersianDigits(economicCode))}]`,
      ),
    )
  }

  const primaryAddress = buyerAddress ?? deliveryAddress
  const extraDeliveryAddress =
    buyerAddress && deliveryAddress && buyerAddress !== deliveryAddress ? deliveryAddress : null

  return `
#box(
  width: 100%,
  fill: rgb("#f8fafc"),
  stroke: 0.6pt + rgb("#e2e8f0"),
  radius: 3pt,
  inset: (x: 7pt, y: 5.5pt),
)[
  #text(weight: "bold", size: 7.5pt, fill: rgb("#0f172a"))[مشخصات خریدار]
  #v(3pt)
  #grid(
    columns: (1fr, 1fr),
    column-gutter: 8pt,
    row-gutter: 3.5pt,
    ${fields.join(',\n    ')}
  )
  ${
    primaryAddress
      ? `#v(3.5pt)\n  ${buildInfoField('نشانی:', tCall(primaryAddress))}`
      : ''
  }
  ${
    extraDeliveryAddress
      ? `#v(2.5pt)\n  ${buildInfoField('آدرس تحویل:', tCall(extraDeliveryAddress))}`
      : ''
  }
]
`
}

function buildItemsTable(items: readonly ProformaOrderItemInput[]): string {
  const rowCells =
    items.length === 0
      ? `table.cell(colspan: 6, align: center, inset: 8pt)[#text(fill: rgb("#6b7280"))[اقلامی برای این سفارش ثبت نشده است.]]`
      : items
          .map((item, idx) => {
            const name = normalizeOptionalText(item.productName) ?? 'کالا'
            const sku = normalizeOptionalText(item.productSku)
            const grade = normalizeOptionalText(item.grade)
            const appendDim = shouldAppendDimension(name, item.dimension)
            const dimLabel = appendDim ? toPersianDigits(item.dimension!.trim()) : null

            const descriptionParts: string[] = [tCall(name)]
            if (dimLabel) {
              descriptionParts.push(`#h(2pt)#text(dir: ltr)[${tCall(dimLabel)}]`)
            }
            if (grade && !name.includes(grade)) {
              descriptionParts.push(`#h(2pt)${tCall(grade)}`)
            }

            const skuBlock = sku
              ? `\n#linebreak()\n#text(size: 6.5pt, fill: rgb("#64748b"), weight: "regular")[کد: #text(dir: ltr)[${tCall(sku)}]]`
              : ''

            return [
              `[#text(fill: rgb("#475569"), weight: "bold")[${tCall(toPersianDigits(idx + 1))}]]`,
              `[#text(weight: "bold", fill: rgb("#0f172a"))[${descriptionParts.join('')}]${skuBlock}]`,
              `[${tCall(formatPackageLabel(item))}]`,
              `[${tCall(formatQuantityLabel(item))}]`,
              `[${tCall(formatAmount(item.unitPrice))}]`,
              `[#text(weight: "bold", fill: rgb("#0f172a"))[${tCall(formatAmount(item.totalPrice))}]]`,
            ].join(', ')
          })
          .join(',\n  ')

  return `
#table(
  columns: (6%, 36%, 13%, 13%, 15%, 17%),
  align: (
    center + horizon,
    start + horizon,
    center + horizon,
    center + horizon,
    end + horizon,
    end + horizon,
  ),
  stroke: (x, y) => (
    bottom: if y == 0 { 0.9pt + rgb("#cbd5e1") } else { 0.45pt + rgb("#e2e8f0") },
  ),
  fill: (_, y) => if y == 0 { rgb("#f1f5f9") } else if calc.odd(y) { white } else { rgb("#fafafa") },
  inset: (x: 3.5pt, y: 4.5pt),
  table.header(repeat: true,
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[ردیف]],
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[شرح کالا]],
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[بسته]],
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[مقدار]],
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[فی (تومان)]],
    [#text(weight: "bold", size: 7.2pt, fill: rgb("#0f172a"))[مبلغ (تومان)]],
  ),
  ${rowCells}
)
`
}

function buildSummaryAndSignatures(order: ProformaOrderInput): string {
  const subtotal = Number.isFinite(order.subtotal) ? order.subtotal : 0
  const discountAmount =
    typeof order.discountAmount === 'number' && Number.isFinite(order.discountAmount)
      ? order.discountAmount
      : 0
  const taxAmount =
    typeof order.taxAmount === 'number' && Number.isFinite(order.taxAmount) ? order.taxAmount : 0
  const finalTotal = Number.isFinite(order.finalTotal) ? order.finalTotal : subtotal

  const amountInWords =
    Number.isFinite(finalTotal) && finalTotal >= 0 ? tomanToWords(finalTotal) : '—'

  const customerNotes = normalizeOptionalText(order.customerNotes)

  const summaryRows: string[] = [
    `
    #grid(
      columns: (1fr, auto),
      [#text(fill: rgb("#334155"), size: 7.5pt)[جمع کالاها:]],
      [#text(weight: "bold", fill: rgb("#0f172a"), size: 7.5pt)[${tCall(`${formatAmount(subtotal)} تومان`)}]],
    )
    `,
  ]

  if (discountAmount > 0) {
    summaryRows.push(`
    #grid(
      columns: (1fr, auto),
      [#text(fill: rgb("#b91c1c"), weight: "bold", size: 7.5pt)[تخفیف:]],
      [#text(fill: rgb("#b91c1c"), weight: "bold", size: 7.5pt)[${tCall(`- ${formatAmount(discountAmount)} تومان`)}]],
    )
    `)
  }

  if (taxAmount > 0) {
    summaryRows.push(`
    #grid(
      columns: (1fr, auto),
      [#text(fill: rgb("#334155"), size: 7.5pt)[مالیات بر ارزش افزوده:]],
      [#text(weight: "bold", fill: rgb("#0f172a"), size: 7.5pt)[${tCall(`${formatAmount(taxAmount)} تومان`)}]],
    )
    `)
  }

  return `
#block(breakable: false)[
  #box(
    width: 100%,
    fill: rgb("#f8fafc"),
    stroke: 0.6pt + rgb("#e2e8f0"),
    radius: 3pt,
    inset: 6pt,
  )[
    ${summaryRows.join('\n    #v(3pt)\n')}
    #v(4pt)
    #box(
      width: 100%,
      fill: white,
      stroke: 1.1pt + rgb("#0f172a"),
      radius: 2.5pt,
      inset: (x: 6pt, y: 4.5pt),
    )[
      #grid(
        columns: (1fr, auto),
        [#text(weight: "bold", size: 8.5pt, fill: rgb("#0f172a"))[مبلغ قابل پرداخت:]],
        [#text(weight: "bold", size: 8.5pt, fill: rgb("#0f172a"))[${tCall(`${formatAmount(finalTotal)} تومان`)}]],
      )
    ]
    #v(4pt)
    #text(size: 7pt, fill: rgb("#475569"))[به حروف: #text(weight: "bold", fill: rgb("#1e293b"))[${tCall(amountInWords)}]]
  ]

  #v(5pt)

  #box(
    width: 100%,
    fill: rgb("#f8fafc"),
    stroke: 0.6pt + rgb("#e2e8f0"),
    radius: 3pt,
    inset: 6pt,
  )[
    #text(weight: "bold", size: 7.5pt, fill: rgb("#0f172a"))[شرایط و توضیحات:]
    #v(2.5pt)
    #set text(size: 7pt, fill: rgb("#334155"))
    • بارگیری و تحویل کالا پس از تأیید پرداخت انجام می‌شود.
    #linebreak()
    • تغییرات احتمالی متراژ و هزینه حمل تا مقصد به عهده خریدار محترم می‌باشد.
    #linebreak()
    • اعتبار این پیش‌فاکتور ۲۴ ساعت از زمان صدور می‌باشد.
    ${
      customerNotes
        ? `#linebreak()\n    #text(weight: "bold", fill: rgb("#0f172a"))[توضیحات سفارش:] ${tCall(customerNotes)}`
        : ''
    }
  ]

  #v(7pt)

  #grid(
    columns: (1fr, 1fr),
    column-gutter: 10pt,
    box(
      width: 100%,
      height: 17mm,
      stroke: (paint: rgb("#cbd5e1"), thickness: 0.6pt, dash: "dashed"),
      radius: 3pt,
      inset: 5pt,
    )[
      #align(center)[
        #text(weight: "bold", size: 7.5pt, fill: rgb("#0f172a"))[مهر و امضای فروشنده]
        #linebreak()
        #text(size: 6.5pt, fill: rgb("#64748b"))[بازرگانی زمانیان]
      ]
    ],
    box(
      width: 100%,
      height: 17mm,
      stroke: (paint: rgb("#cbd5e1"), thickness: 0.6pt, dash: "dashed"),
      radius: 3pt,
      inset: 5pt,
    )[
      #align(center)[
        #text(weight: "bold", size: 7.5pt, fill: rgb("#0f172a"))[مهر و امضای خریدار]
      ]
    ],
  )
]
`
}

function buildTypstDocument(order: ProformaOrderInput): string {
  const createdAtDate = toValidDate(order.createdAt)
  const validUntilDate =
    toValidDate(order.validUntil) ??
    (createdAtDate ? new Date(createdAtDate.getTime() + PROFORMA_VALIDITY_MS) : null)

  const orderNumberDisplay = toPersianDigits(
    normalizeOptionalText(order.orderNumber) ?? '—',
  )
  const issuedAtDisplay = formatJalaliDateTime(createdAtDate)
  const validUntilDisplay = formatJalaliDateTime(validUntilDate)

  return `
#let fa-digits(n) = str(n).replace("0", "۰").replace("1", "۱").replace("2", "۲").replace("3", "۳").replace("4", "۴").replace("5", "۵").replace("6", "۶").replace("7", "۷").replace("8", "۸").replace("9", "۹")
#let t(s) = [#s]

#set page(
  paper: "a5",
  flipped: false,
  margin: (top: 8mm, bottom: 11mm, x: 8mm),
  footer: context [
    #line(length: 100%, stroke: 0.5pt + rgb("#e2e8f0"))
    #v(2.5pt)
    #set text(size: 6.8pt, fill: rgb("#64748b"))
    #grid(
      columns: (1fr, auto),
      [بازرگانی زمانیان — پیش‌فاکتور فروش],
      [صفحه #fa-digits(counter(page).get().first()) از #fa-digits(counter(page).final().first())],
    )
  ],
)

#set text(font: "Vazirmatn", dir: rtl, lang: "fa", size: 7.5pt, fill: rgb("#0f172a"))
#set par(leading: 0.6em)

// Header
#grid(
  columns: (1fr, auto),
  align: (start + horizon, end + horizon),
  column-gutter: 8pt,
  [
    #grid(
      columns: (auto, auto),
      align: (center + horizon, start + horizon),
      column-gutter: 6pt,
      [
        #box(
          width: 11mm,
          height: 11mm,
          radius: 2.5pt,
          clip: true,
        )[
          #image("${VIRTUAL_LOGO_TYPST_PATH}", width: 11mm, height: 11mm, fit: "contain")
        ]
      ],
      [
        #text(size: 11.5pt, weight: "bold", fill: rgb("#0f172a"))[بازرگانی زمانیان]
        #v(1.5pt)
        #text(size: 8pt, weight: "bold", fill: rgb("#475569"))[پیش‌فاکتور فروش]
      ],
    )
  ],
  [
    #box(
      fill: rgb("#f8fafc"),
      stroke: 0.6pt + rgb("#e2e8f0"),
      radius: 3pt,
      inset: (x: 6pt, y: 4.5pt),
    )[
      #set text(size: 7pt)
      #grid(
        columns: (auto, auto),
        column-gutter: 8pt,
        row-gutter: 2.5pt,
        align: (start, end),
        [#text(fill: rgb("#64748b"))[شماره پیش‌فاکتور:]],
        [#text(weight: "bold", dir: ltr)[${tCall(orderNumberDisplay)}]],
        [#text(fill: rgb("#64748b"))[تاریخ صدور:]],
        [#text(weight: "bold")[${tCall(issuedAtDisplay)}]],
        [#text(fill: rgb("#64748b"))[معتبر تا:]],
        [#text(weight: "bold", fill: rgb("#334155"))[${tCall(validUntilDisplay)}]],
      )
    ]
  ],
)

#v(5pt)
${buildBuyerCard(order)}
#v(5pt)
${buildItemsTable(order.items)}
#v(6pt)
${buildSummaryAndSignatures(order)}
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
