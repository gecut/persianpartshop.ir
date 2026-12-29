import { formatToman } from '@/lib/utils/currency'
import { tomanToPersianWords } from './_invoice-format'

interface InvoiceTotalsProps {
  subtotal: number
  discountAmount: number
  taxAmount: number
  finalTotal: number
}

export function InvoiceTotals({ subtotal, discountAmount, taxAmount, finalTotal }: InvoiceTotalsProps) {
  const rounded = Math.round(finalTotal)
  const adjustments: Array<[label: string, amount: number]> = []
  if (discountAmount > 0) adjustments.push(['تخفیف', discountAmount])
  if (taxAmount > 0) adjustments.push(['مالیات بر ارزش افزوده', taxAmount])
  // Without adjustments the subtotal equals the payable amount.
  if (adjustments.length > 0) adjustments.unshift(['جمع کالاها', subtotal])

  return (
    <div className="mt-[13px] space-y-[13px]">
      {adjustments.length > 0 && (
        <dl className="space-y-2 px-4 text-xs text-foreground @md:px-[23px]">
          {adjustments.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt>{label}</dt>
              <dd className="w-[82px] @md:w-[98px]">{formatToman(amount)}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="relative flex min-h-[112px] flex-col justify-between gap-2 overflow-hidden rounded-[14px] bg-(--proforma-brand) px-4 py-4 font-bold text-white @md:min-h-[128px] @md:px-[23px] @md:py-5">
        <img
          src="/assets/images/persepolis-rosette.svg"
          alt=""
          aria-hidden="true"
          className="absolute -end-28 top-1/2 size-44 -translate-y-1/2 @md:-end-[79px] @md:size-[219px]"
        />
        <p className="relative text-xs">مبلغ قابل پرداخت</p>
        <p className="relative flex flex-wrap items-baseline gap-x-2">
          <span className="text-[26px] leading-none font-extrabold @md:text-[37px]">{formatToman(finalTotal)}</span>
          <span className="text-sm">تومان</span>
        </p>
        <p className="relative max-w-[340px] text-[11px] leading-relaxed">
          {Number.isSafeInteger(rounded) && rounded >= 0 ? tomanToPersianWords(rounded) : '—'}
        </p>
      </div>
    </div>
  )
}
