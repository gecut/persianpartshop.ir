import { toPersianDigits } from '@/lib/utils/currency'
import type { Order } from '@/modules/orders/order-types'
import { formatInvoiceDate, formatInvoiceTime, invoiceValidUntil } from './_invoice-format'

interface InvoiceBuyerCardProps {
  order: Order
}

export function InvoiceBuyerCard({ order }: InvoiceBuyerCardProps) {
  const company = order.storeName?.trim()
  const person = order.customerName?.trim() || '—'
  const validUntil = order.createdAt ? invoiceValidUntil(order.createdAt) : null

  return (
    <div className="flex justify-between gap-4 px-4 py-4 @md:px-[23px] @md:py-[18px]">
      <div className="min-w-0 space-y-1">
        <p className="text-[10px] font-bold text-(--proforma-brand)">خریدار</p>
        <p className="text-[13px] font-bold text-foreground @md:text-sm">{company || person}</p>
        {(company || order.customerPhone) && (
          <p className="flex flex-wrap gap-x-3 text-xs text-foreground">
            {company && <span>{person}</span>}
            {order.customerPhone && <bdi dir="ltr">{toPersianDigits(order.customerPhone)}</bdi>}
          </p>
        )}
      </div>

      {validUntil && (
        <div className="shrink-0 space-y-1 @md:w-[98px]">
          <p className="text-[10px] font-bold text-(--proforma-brand)">اعتبار قیمت تا</p>
          <p className="text-[13px] font-bold whitespace-nowrap text-foreground @md:text-sm">
            {formatInvoiceDate(validUntil)}
          </p>
          <p className="text-xs text-foreground">
            ساعت <bdi dir="ltr">{formatInvoiceTime(validUntil)}</bdi>
          </p>
        </div>
      )}
    </div>
  )
}
