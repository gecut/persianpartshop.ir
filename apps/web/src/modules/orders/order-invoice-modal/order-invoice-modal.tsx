import { Alert, Button } from '@heroui/react'
import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { formatPersianDateTime } from '@/lib/utils/date'
import { formatTrackingNumber } from '@/lib/utils/tracking-number'
import type { Order } from '@/modules/orders/order-types'
import { InvoiceActionBar } from './_invoice-action-bar'
import { InvoiceBuyerCard } from './_invoice-buyer-card'
import { InvoiceHeader } from './_invoice-header'
import { InvoiceItemsTable } from './_invoice-items-table'
import { InvoiceSignatures } from './_invoice-signatures'
import { InvoiceTerms } from './_invoice-terms'
import { InvoiceTotals } from './_invoice-totals'
import { isCancelledOrderStatus } from './_proforma-helpers'
import { useProformaPdf } from './_use-proforma-pdf'

export interface OrderInvoiceModalProps {
  order: Order | null
  savedAt?: number
  isOpen: boolean
  onClose: () => void
}

export function OrderInvoiceModal({
  order,
  savedAt,
  isOpen,
  onClose,
}: OrderInvoiceModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {
    onCloseRef.current = onClose
  })

  const hasOrder = Boolean(order)
  const formattedInvoiceNumber = order
    ? formatTrackingNumber(order.orderNumber || order.id)
    : ''

  const handleFallbackHtmlPrint = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    const originalTitle = document.title
    let restored = false
    const restore = () => {
      if (restored) return
      restored = true
      document.title = originalTitle
    }
    document.title = `پیش‌فاکتور_${formattedInvoiceNumber.replace(/\s+/g, '_')}`
    window.addEventListener('afterprint', restore, { once: true })
    window.setTimeout(restore, 60_000)
    window.print()
  }, [formattedInvoiceNumber])

  const pdf = useProformaPdf({
    order,
    isOpen,
    formattedInvoiceNumber,
    onFallbackHtmlPrint: handleFallbackHtmlPrint,
  })

  useEffect(() => {
    if (!isOpen || !hasOrder) return
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialogRef.current?.focus()

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus()
      }
    }
  }, [isOpen, hasOrder])

  if (!order || typeof document === 'undefined') return null

  const subtotal = order.subtotal ?? 0
  const discountAmount = order.discountAmount ?? 0
  const taxAmount = order.taxAmount ?? 0
  const finalTotal = order.finalTotal ?? subtotal
  const isCancelled = isCancelledOrderStatus(order.status)

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          id="order-invoice-portal"
          key="invoice-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs overflow-y-auto overscroll-contain print:static print:p-0 print:bg-white print:overflow-visible print:z-auto print:block print:w-full print:m-0"
        >
          <div className="min-h-full w-full flex flex-col items-center justify-start p-2 sm:p-4 md:p-6 pb-12 sm:pb-16 print:p-0 print:block print:w-full print:m-0">
            <InvoiceActionBar
              formattedInvoiceNumber={formattedInvoiceNumber}
              hasPdf={pdf.hasPdf}
              isLoading={pdf.isLoading}
              isDownloading={pdf.isDownloading}
              isSharing={pdf.isSharing}
              isPrinting={pdf.isPrinting}
              canShare={pdf.canShare}
              isOffline={pdf.isOffline}
              isCancelled={isCancelled}
              onClose={onClose}
              onDownload={() => {
                void pdf.downloadPdf()
              }}
              onShare={() => {
                void pdf.sharePdf()
              }}
              onPrint={() => {
                void pdf.printPdf()
              }}
            />

            {pdf.error && (
              <div className="w-full max-w-[560px] mb-3 no-print" dir="rtl">
                <Alert
                  status={
                    pdf.error.code === 'cancelled' || pdf.error.code === 'unauthorized'
                      ? 'danger'
                      : 'warning'
                  }
                >
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>وضعیت فایل PDF پیش‌فاکتور</Alert.Title>
                    <Alert.Description>{pdf.error.message}</Alert.Description>
                  </Alert.Content>
                  {pdf.error.code !== 'cancelled' && !pdf.isOffline && (
                    <Button
                      type="button"
                      size="sm"
                      variant="tertiary"
                      onPress={pdf.retry}
                      className="shrink-0"
                    >
                      تلاش مجدد
                    </Button>
                  )}
                </Alert>
              </div>
            )}

            <div
              id="printable-invoice"
              data-selectable="true"
              className="proforma-print-sheet w-full max-w-[560px] bg-surface text-foreground rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 border border-border/60 print:rounded-none print:shadow-none print:p-0 print:m-0 print:w-full print:max-w-none print:border-none text-start font-sans select-text box-border mx-auto"
              dir="rtl"
            >
              <InvoiceHeader
                order={order}
                formattedInvoiceNumber={formattedInvoiceNumber}
              />

              {savedAt && (
                <p className="mb-3 text-xs text-muted no-print">
                  نسخهٔ ذخیره‌شدهٔ سند · آخرین دریافت {formatPersianDateTime(savedAt)}
                </p>
              )}

              <InvoiceBuyerCard order={order} />

              <InvoiceItemsTable order={order} />

              <div className="proforma-keep-together break-inside-avoid">
                <InvoiceTotals
                  subtotal={subtotal}
                  discountAmount={discountAmount}
                  taxAmount={taxAmount}
                  finalTotal={finalTotal}
                />

                <InvoiceTerms order={order} />

                <InvoiceSignatures />
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
