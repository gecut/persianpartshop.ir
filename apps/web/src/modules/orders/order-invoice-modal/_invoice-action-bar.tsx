import { Button, Spinner } from '@heroui/react'
import { DownloadMinimalisticIcon, ShareIcon } from '@solar-icons/react/linear'
import { ArrowRightIcon, PrinterIcon, XIcon } from '@/components/ui/icons'

interface InvoiceActionBarProps {
  formattedInvoiceNumber: string
  hasPdf: boolean
  isLoading: boolean
  isDownloading: boolean
  isSharing: boolean
  isPrinting: boolean
  canShare: boolean
  isOffline: boolean
  isCancelled: boolean
  onClose: () => void
  onDownload: () => void
  onShare: () => void
  onPrint: () => void
}

export function InvoiceActionBar({
  formattedInvoiceNumber,
  hasPdf,
  isLoading,
  isDownloading,
  isSharing,
  isPrinting,
  canShare,
  isOffline,
  isCancelled,
  onClose,
  onDownload,
  onShare,
  onPrint,
}: InvoiceActionBarProps) {
  const isPdfBusy = isDownloading || isLoading
  const pdfActionsDisabled = isCancelled || (isOffline && !hasPdf)

  return (
    <div
      className="w-full max-w-[560px] bg-surface border border-border/70 rounded-2xl p-2.5 sm:p-3 mb-3 sm:mb-4 shadow-xl flex flex-col gap-2.5 no-print sticky top-2 z-10 box-border"
      dir="rtl"
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            type="button"
            size="sm"
            variant="tertiary"
            onPress={onClose}
            aria-label="بازگشت"
            className="shrink-0"
          >
            <ArrowRightIcon size={16} aria-hidden="true" />
            <span>بازگشت</span>
          </Button>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-extrabold text-foreground truncate">
              پیش‌فاکتور رسمی (A5)
            </span>
            <span className="text-[11px] text-muted truncate">
              شماره <bdi dir="ltr">{formattedInvoiceNumber}</bdi>
            </span>
          </div>
        </div>

        <Button
          type="button"
          isIconOnly
          size="sm"
          variant="ghost"
          onPress={onClose}
          aria-label="بستن"
          className="shrink-0 text-muted"
        >
          <XIcon size={16} aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          onPress={onDownload}
          isPending={isPdfBusy}
          isDisabled={pdfActionsDisabled}
          className="flex-1 min-w-[120px]"
        >
          {({ isPending }) => (
            <>
              {isPending ? (
                <Spinner color="current" size="sm" />
              ) : (
                <DownloadMinimalisticIcon size={16} aria-hidden="true" />
              )}
              <span>{isDownloading ? 'در حال دریافت...' : 'دانلود PDF'}</span>
            </>
          )}
        </Button>

        {canShare && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onPress={onShare}
            isPending={isSharing}
            isDisabled={pdfActionsDisabled || isLoading}
            className="flex-1 min-w-[110px]"
          >
            {({ isPending }) => (
              <>
                {isPending ? (
                  <Spinner color="current" size="sm" />
                ) : (
                  <ShareIcon size={16} aria-hidden="true" />
                )}
                <span>اشتراک‌گذاری</span>
              </>
            )}
          </Button>
        )}

        <Button
          type="button"
          size="sm"
          variant="tertiary"
          onPress={onPrint}
          isPending={isPrinting}
          isDisabled={isCancelled}
          className="flex-1 min-w-[104px]"
        >
          {({ isPending }) => (
            <>
              {isPending ? (
                <Spinner color="current" size="sm" />
              ) : (
                <PrinterIcon size={16} aria-hidden="true" />
              )}
              <span>چاپ A5</span>
            </>
          )}
        </Button>
      </div>
    </div>
  )
}
