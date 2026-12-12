import type { StockImportRow } from '@persianpart/contract'

const modeLabels = { stock: 'موجودی', price: 'قیمت', kimia: 'موجودی کیمیا' } as const

export interface ImportSummary {
  /** Audit target and SMS subject, e.g. «موجودی انبار مرکزی». */
  subject: string
  details: string
  changedRows: number
}

const changedStock = (row: StockImportRow) => row.inventorySqm !== undefined && row.inventorySqm !== row.previousInventory
const changedPrice = (row: StockImportRow) => row.basePricePerSqm !== undefined && row.basePricePerSqm !== row.previousPrice

export function summarizeImport(mode: keyof typeof modeLabels, rows: StockImportRow[], warehouseName: string | null): ImportSummary {
  const stock = rows.filter(changedStock).length
  const price = rows.filter(changedPrice).length
  const zeroed = rows.filter(row => row.missingFromFile && changedStock(row)).length
  const parts = [`بارگذاری فایل ${modeLabels[mode]}`, `${rows.length} ردیف`]
  if (warehouseName) parts.push(`${stock} تغییر موجودی`)
  if (zeroed) parts.push(`${zeroed} کالای غایب صفر شد`)
  if (price) parts.push(`${price} تغییر قیمت`)
  return {
    subject: warehouseName ? `${modeLabels[mode]} انبار ${warehouseName}` : 'قیمت کالاها',
    details: parts.join('، '),
    changedRows: rows.filter(row => changedStock(row) || changedPrice(row)).length,
  }
}
