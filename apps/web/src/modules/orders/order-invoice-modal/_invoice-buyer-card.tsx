import { toPersianDigits } from '@/lib/utils/currency'
import type { Order } from '@/modules/orders/order-types'

interface InvoiceBuyerCardProps {
  order: Order
}

export function InvoiceBuyerCard({ order }: InvoiceBuyerCardProps) {
  const nationalCode = order.nationalCode?.trim()
  const economicCode = order.economicCode?.trim()
  const deliveryAddress = order.deliveryAddress?.trim()

  return (
    <div className="mb-3 sm:mb-4 px-3 py-2.5 bg-default-100 rounded-xl space-y-1.5 text-[11px] sm:text-xs print:mb-2.5 print:px-2.5 print:py-1.5 print:text-[8.5px]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-extrabold text-foreground">خریدار</span>
        <span>
          <span className="text-muted">نام: </span>
          <strong className="text-foreground font-bold">
            {order.customerName || '—'}
          </strong>
        </span>
        <span>
          <span className="text-muted">همراه: </span>
          <span className="text-foreground font-semibold">
            {order.customerPhone ? (
              <bdi dir="ltr">{toPersianDigits(order.customerPhone)}</bdi>
            ) : (
              '—'
            )}
          </span>
        </span>
        {order.storeName && (
          <span>
            <span className="text-muted">فروشگاه: </span>
            <strong className="text-foreground font-bold">
              {order.storeName}
            </strong>
          </span>
        )}
        {nationalCode && (
          <span>
            <span className="text-muted">کد ملی: </span>
            <span className="text-foreground font-semibold">
              <bdi dir="ltr">{toPersianDigits(nationalCode)}</bdi>
            </span>
          </span>
        )}
        {economicCode && (
          <span>
            <span className="text-muted">کد اقتصادی: </span>
            <span className="text-foreground font-semibold">
              <bdi dir="ltr">{toPersianDigits(economicCode)}</bdi>
            </span>
          </span>
        )}
      </div>

      {deliveryAddress && (
        <p className="text-[11px] text-foreground/85 leading-relaxed print:text-[8px]">
          <span className="text-muted">نشانی: </span>
          <span>{deliveryAddress}</span>
        </p>
      )}
    </div>
  )
}
