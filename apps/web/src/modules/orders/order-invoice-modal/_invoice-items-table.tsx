import { formatToman, toPersianDigits } from '@/lib/utils/currency'
import { formatCartons, formatUnit } from '@/lib/utils/unit'
import type { Order } from '@/modules/orders/order-types'
import { formatInvoiceQuantity } from './_invoice-format'
import { shouldShowItemDimension } from './_proforma-helpers'

interface InvoiceItemsTableProps {
  order: Order
}

// Numbers align on their right edge so units sit under units; the column edge matches the header facts.
export function InvoiceItemsTable({ order }: InvoiceItemsTableProps) {
  return (
    <div className="proforma-items rounded-[14px] border border-(--proforma-brand) px-4 py-1 @md:px-[22px]">
      <table className="w-full table-fixed border-collapse text-xs text-foreground">
        <caption className="sr-only">اقلام پیش‌فاکتور</caption>
        <thead>
          <tr className="text-[10px] text-(--proforma-brand)">
            <th scope="col" className="py-2 text-start font-bold">کالا</th>
            <th scope="col" className="w-[88px] py-2 text-start font-bold @md:w-[106px]">مقدار</th>
            <th scope="col" className="hidden w-[60px] py-2 text-start font-bold @md:table-cell">فی</th>
            <th scope="col" className="w-[82px] py-2 text-start font-bold @md:w-[98px]">مبلغ (تومان)</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, idx) => {
            const isOther = item.productType === 'other'
            const showDimension = shouldShowItemDimension(item.productName, item.dimension)
            const packages = isOther ? '' : formatCartons(item.cartonCount, item.cartonsPerPallet)

            return (
              <tr
                key={`${item.productId}-${idx}`}
                className="break-inside-avoid border-t border-(--proforma-rule)"
              >
                <th scope="row" className="py-2.5 pe-2 text-start align-middle font-normal">
                  <span className="block leading-snug font-bold break-words">
                    {item.productName}
                    {showDimension && (
                      <>
                        {' '}
                        <bdi dir="ltr">{toPersianDigits(item.dimension)}</bdi>
                      </>
                    )}
                  </span>
                  {item.grade && <span className="mt-0.5 block text-[10px]">{item.grade}</span>}
                </th>
                <td className="py-2.5 pe-1 align-middle">
                  <span className="block">
                    {formatInvoiceQuantity(item.deliverableArea)}{' '}
                    <span className="text-[10px]">{isOther ? formatUnit(item.unit) : 'مترمربع'}</span>
                  </span>
                  {packages && <span className="mt-0.5 block text-[10px]">{packages}</span>}
                </td>
                <td className="hidden py-2.5 align-middle @md:table-cell">{formatToman(item.unitPrice)}</td>
                <td className="py-2.5 align-middle">
                  <span className="block font-bold">{formatToman(item.totalPrice)}</span>
                  <span className="mt-0.5 block text-[10px] @md:hidden">فی {formatToman(item.unitPrice)}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
