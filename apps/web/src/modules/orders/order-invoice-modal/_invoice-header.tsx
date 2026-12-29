import type { Order } from '@/modules/orders/order-types'
import { formatInvoiceDate } from './_invoice-format'

interface InvoiceHeaderProps {
  order: Order
  formattedInvoiceNumber: string
}

export function InvoiceHeader({ order, formattedInvoiceNumber }: InvoiceHeaderProps) {
  return (
    <div className="flex items-stretch gap-2.5 @md:gap-[13px]">
      <div className="flex w-[68px] shrink-0 items-center justify-center rounded-[14px] bg-(--proforma-brand) py-3 @md:w-[91px]">
        <img
          src="/assets/images/persepolis-emblem.svg"
          alt="کاشی پرسپولیس"
          className="h-20 w-auto @md:h-[106px]"
        />
      </div>

      <div className="flex min-w-0 flex-1 justify-between gap-3 rounded-[14px] bg-(--proforma-tint) px-4 py-4 @md:px-[23px] @md:py-5">
        <div className="flex min-w-0 flex-col justify-between gap-2">
          <h1
            id="invoice-title"
            className="text-[22px] leading-tight font-extrabold text-(--proforma-brand) @md:text-[33px]"
          >
            پیش‌فاکتور
          </h1>
          <div className="space-y-1">
            <p className="text-xs font-bold text-foreground @md:text-sm">بازرگانی زمانیان</p>
            <p className="text-[10px] text-foreground">کاشی پرسپولیس</p>
          </div>
        </div>

        <dl className="flex shrink-0 flex-col justify-between gap-2 @md:w-[98px]">
          <div>
            <dt className="text-[10px] font-bold text-(--proforma-brand)">شماره</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-foreground @md:text-[17px]">
              <bdi dir="ltr">{formattedInvoiceNumber}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold text-(--proforma-brand)">تاریخ صدور</dt>
            <dd className="mt-0.5 text-xs text-foreground">
              {order.createdAt ? formatInvoiceDate(order.createdAt) : order.date}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  )
}
