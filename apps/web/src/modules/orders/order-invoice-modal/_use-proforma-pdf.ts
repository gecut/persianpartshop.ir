import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/components/feedback/toast'
import { useOnline } from '@/lib/use-online'
import type { Order } from '@/modules/orders/order-types'
import {
  buildProformaFilename,
  buildProformaPdfUrl,
  isAndroidDevice,
  isCancelledOrderStatus,
  isIosDevice,
  isStandalonePwa,
  isValidPdfBytes,
  mapProformaHttpError,
  resolveDownloadStrategy,
  resolvePrintStrategy,
  type ProformaErrorInfo,
} from './_proforma-helpers'

const FETCH_TIMEOUT_MS = 20_000
const IFRAME_LOAD_TIMEOUT_MS = 5_000
const IFRAME_AFTER_PRINT_FALLBACK_MS = 60_000
const TOKEN_STORAGE_KEY = 'persianpart_token'

interface CachedPdf {
  orderId: string
  blob: Blob
  url: string
}

export interface UseProformaPdfOptions {
  order: Order | null
  isOpen: boolean
  formattedInvoiceNumber: string
  onFallbackHtmlPrint: () => void
}

export interface UseProformaPdfResult {
  hasPdf: boolean
  isLoading: boolean
  isDownloading: boolean
  isSharing: boolean
  isPrinting: boolean
  canShare: boolean
  isOffline: boolean
  error: ProformaErrorInfo | null
  retry: () => void
  downloadPdf: () => Promise<void>
  sharePdf: () => Promise<void>
  printPdf: () => Promise<void>
}

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim()
  if (configured) return configured
  if (typeof window !== 'undefined') return window.location.origin
  return ''
}

function detectFileShareSupport(): boolean {
  if (typeof navigator === 'undefined' || typeof File === 'undefined') return false
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false
  }
  try {
    const probe = new File(['%PDF-1.4'], 'proforma.pdf', { type: 'application/pdf' })
    return navigator.canShare({ files: [probe] })
  } catch {
    return false
  }
}

export function useProformaPdf({
  order,
  isOpen,
  formattedInvoiceNumber,
  onFallbackHtmlPrint,
}: UseProformaPdfOptions): UseProformaPdfResult {
  const online = useOnline()
  const [canShare] = useState<boolean>(() => detectFileShareSupport())
  const [hasPdf, setHasPdf] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isSharing, setIsSharing] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)
  const [error, setError] = useState<ProformaErrorInfo | null>(null)
  const [retryToken, setRetryToken] = useState(0)

  const cacheRef = useRef<CachedPdf | null>(null)
  const lastErrorRef = useRef<ProformaErrorInfo | null>(null)
  const inFlightRef = useRef<{
    orderId: string
    promise: Promise<CachedPdf | null>
    controller: AbortController
  } | null>(null)
  const iframeCleanupRef = useRef<(() => void) | null>(null)
  const isMountedRef = useRef(true)

  const setErrorState = useCallback((nextError: ProformaErrorInfo | null) => {
    lastErrorRef.current = nextError
    if (isMountedRef.current) {
      setError(nextError)
    }
  }, [])

  const revokeCache = useCallback(() => {
    if (cacheRef.current) {
      URL.revokeObjectURL(cacheRef.current.url)
      cacheRef.current = null
    }
    if (isMountedRef.current) {
      setHasPdf(false)
    }
  }, [])

  const abortInFlight = useCallback(() => {
    if (inFlightRef.current) {
      inFlightRef.current.controller.abort()
      inFlightRef.current = null
    }
  }, [])

  const cleanupPrintIframe = useCallback(() => {
    if (iframeCleanupRef.current) {
      iframeCleanupRef.current()
      iframeCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      abortInFlight()
      cleanupPrintIframe()
      revokeCache()
    }
  }, [abortInFlight, cleanupPrintIframe, revokeCache])

  const fetchPdfForOrder = useCallback(
    async (targetOrder: Order): Promise<CachedPdf | null> => {
      if (cacheRef.current?.orderId === targetOrder.id) {
        return cacheRef.current
      }

      if (inFlightRef.current?.orderId === targetOrder.id) {
        return inFlightRef.current.promise
      }

      if (isCancelledOrderStatus(targetOrder.status)) {
        const cancelledErr: ProformaErrorInfo = {
          code: 'cancelled',
          message: 'امکان صدور پیش‌فاکتور برای سفارش لغوشده وجود ندارد.',
        }
        setErrorState(cancelledErr)
        if (isMountedRef.current) setIsLoading(false)
        return null
      }

      const isCurrentlyOnline = typeof navigator !== 'undefined' ? navigator.onLine : online
      if (!isCurrentlyOnline) {
        const offlineErr: ProformaErrorInfo = {
          code: 'offline',
          message: 'در حالت آفلاین دانلود PDF ممکن نیست؛ چاپ صفحه در دسترس است.',
        }
        setErrorState(offlineErr)
        if (isMountedRef.current) setIsLoading(false)
        return null
      }

      const token =
        typeof window !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null
      if (!token) {
        const authErr: ProformaErrorInfo = {
          code: 'unauthorized',
          message: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد حساب کاربری شوید.',
        }
        setErrorState(authErr)
        if (isMountedRef.current) setIsLoading(false)
        return null
      }

      abortInFlight()
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => {
        controller.abort(new DOMException('Proforma PDF request timed out', 'TimeoutError'))
      }, FETCH_TIMEOUT_MS)

      setErrorState(null)
      if (isMountedRef.current) {
        setIsLoading(true)
      }

      const promise = (async (): Promise<CachedPdf | null> => {
        try {
          const url = buildProformaPdfUrl(getApiBaseUrl(), targetOrder.id)
          const response = await fetch(url, {
            method: 'GET',
            signal: controller.signal,
            cache: 'no-store',
            headers: {
              Accept: 'application/pdf',
              Authorization: `Bearer ${token}`,
            },
          })

          if (!response.ok) {
            let serverMessage: string | null = null
            try {
              const json = (await response.json()) as { error?: unknown }
              if (typeof json?.error === 'string') {
                serverMessage = json.error
              }
            } catch {
              // Ignore non-JSON error body
            }
            const errInfo = mapProformaHttpError(response.status, serverMessage)
            if (!controller.signal.aborted) {
              setErrorState(errInfo)
            }
            return null
          }

          const buffer = await response.arrayBuffer()
          if (controller.signal.aborted) {
            return null
          }

          const bytes = new Uint8Array(buffer)
          if (!isValidPdfBytes(bytes)) {
            setErrorState({
              code: 'invalid_pdf',
              message: 'فایل دریافتی پیش‌فاکتور معتبر نیست.',
            })
            return null
          }

          const blob = new Blob([buffer], { type: 'application/pdf' })
          const objectUrl = URL.createObjectURL(blob)

          if (controller.signal.aborted || !isMountedRef.current) {
            URL.revokeObjectURL(objectUrl)
            return null
          }

          revokeCache()
          const cached: CachedPdf = { orderId: targetOrder.id, blob, url: objectUrl }
          cacheRef.current = cached
          setHasPdf(true)
          setErrorState(null)
          return cached
        } catch (err) {
          if (controller.signal.aborted && !(err instanceof DOMException && err.name === 'TimeoutError')) {
            return null
          }
          setErrorState({
            code: 'server_error',
            message:
              'دریافت فایل PDF از سرور انجام نشد. می‌توانید از چاپ صفحه استفاده کنید.',
          })
          return null
        } finally {
          window.clearTimeout(timeoutId)
          if (inFlightRef.current?.controller === controller) {
            inFlightRef.current = null
          }
          if (isMountedRef.current) {
            setIsLoading(false)
          }
        }
      })()

      inFlightRef.current = { orderId: targetOrder.id, promise, controller }
      return promise
    },
    [abortInFlight, online, revokeCache, setErrorState],
  )

  useEffect(() => {
    if (!isOpen || !order) {
      abortInFlight()
      cleanupPrintIframe()
      revokeCache()
      setErrorState(null)
      setIsLoading(false)
      return
    }

    if (cacheRef.current && cacheRef.current.orderId !== order.id) {
      revokeCache()
    }

    void fetchPdfForOrder(order)
  }, [isOpen, order?.id, order?.status, online, retryToken, abortInFlight, cleanupPrintIframe, fetchPdfForOrder, order, revokeCache, setErrorState])

  const retry = useCallback(() => {
    revokeCache()
    setRetryToken((prev) => prev + 1)
  }, [revokeCache])

  const downloadPdf = useCallback(async () => {
    if (!order) return

    const filename = buildProformaFilename(order.orderNumber, order.id)
    const isIos = isIosDevice(typeof navigator !== 'undefined' ? navigator : null)
    const isStandalone = isStandalonePwa(
      typeof window !== 'undefined' ? window : null,
      typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : null,
    )

    let cached = cacheRef.current?.orderId === order.id ? cacheRef.current : null
    if (!cached) {
      setIsDownloading(true)
      try {
        cached = await fetchPdfForOrder(order)
      } finally {
        if (isMountedRef.current) setIsDownloading(false)
      }
    }

    if (!cached) {
      toast.error(
        'دانلود پیش‌فاکتور انجام نشد',
        lastErrorRef.current?.message || 'اتصال اینترنت یا وضعیت سفارش را بررسی کنید.',
      )
      return
    }

    const strategy = resolveDownloadStrategy({ isIos, isStandalone })
    if (strategy === 'open-blob') {
      const opened = window.open(cached.url, '_blank', 'noopener,noreferrer')
      if (opened) return
    }

    const anchor = document.createElement('a')
    anchor.href = cached.url
    anchor.download = filename
    anchor.rel = 'noopener noreferrer'
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    window.setTimeout(() => {
      anchor.remove()
    }, 150)
  }, [fetchPdfForOrder, order])

  const sharePdf = useCallback(async () => {
    if (!order) return
    if (!canShare) {
      toast.info(
        'اشتراک‌گذاری مستقیم پشتیبانی نمی‌شود',
        'در این مرورگر از گزینهٔ «دانلود PDF» استفاده کنید.',
      )
      return
    }

    const filename = buildProformaFilename(order.orderNumber, order.id)
    let cached = cacheRef.current?.orderId === order.id ? cacheRef.current : null
    setIsSharing(true)
    try {
      if (!cached) {
        cached = await fetchPdfForOrder(order)
      }
      if (!cached) {
        toast.error(
          'آماده‌سازی فایل انجام نشد',
          lastErrorRef.current?.message || 'لطفاً دوباره تلاش کنید.',
        )
        return
      }

      const file = new File([cached.blob], filename, { type: 'application/pdf' })
      if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
        toast.info(
          'اشتراک‌گذاری مستقیم پشتیبانی نمی‌شود',
          'از گزینهٔ «دانلود PDF» استفاده کنید.',
        )
        return
      }

      await navigator.share({
        files: [file],
        title: `پیش‌فاکتور ${formattedInvoiceNumber}`,
        text: `پیش‌فاکتور سفارش ${formattedInvoiceNumber}`,
      })
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return
      }
      toast.error('اشتراک‌گذاری انجام نشد', 'لطفاً فایل را دانلود و سپس ارسال کنید.')
    } finally {
      if (isMountedRef.current) setIsSharing(false)
    }
  }, [canShare, fetchPdfForOrder, formattedInvoiceNumber, order])

  const printPdf = useCallback(async () => {
    if (!order) return

    const isIos = isIosDevice(typeof navigator !== 'undefined' ? navigator : null)
    const isAndroid = isAndroidDevice(typeof navigator !== 'undefined' ? navigator : null)
    const isStandalone = isStandalonePwa(
      typeof window !== 'undefined' ? window : null,
      typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : null,
    )

    let cached = cacheRef.current?.orderId === order.id ? cacheRef.current : null
    if (!cached && online && !isIos && !isAndroid && !isStandalone && !error) {
      setIsPrinting(true)
      try {
        cached = await fetchPdfForOrder(order)
      } finally {
        if (isMountedRef.current) setIsPrinting(false)
      }
    }

    const strategy = resolvePrintStrategy({
      isOnline: online,
      hasPdfBlob: Boolean(cached),
      isIos,
      isAndroid,
      isStandalone,
    })

    if (strategy === 'html-fallback' || !cached) {
      onFallbackHtmlPrint()
      return
    }

    cleanupPrintIframe()
    setIsPrinting(true)

    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '1px'
    iframe.style.height = '1px'
    iframe.style.opacity = '0'
    iframe.style.pointerEvents = 'none'
    iframe.style.border = '0'
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1

    let cleaned = false
    let loadTimeoutId = 0
    let afterPrintTimeoutId = 0
    let printDelayTimeoutId = 0

    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      window.clearTimeout(loadTimeoutId)
      window.clearTimeout(afterPrintTimeoutId)
      window.clearTimeout(printDelayTimeoutId)
      window.removeEventListener('afterprint', cleanup)
      try {
        iframe.contentWindow?.removeEventListener('afterprint', cleanup)
      } catch {
        // Ignore cross-context access errors
      }
      iframe.remove()
      if (iframeCleanupRef.current === cleanup) {
        iframeCleanupRef.current = null
      }
      if (isMountedRef.current) {
        setIsPrinting(false)
      }
    }

    iframeCleanupRef.current = cleanup

    const triggerFallback = () => {
      cleanup()
      onFallbackHtmlPrint()
    }

    loadTimeoutId = window.setTimeout(triggerFallback, IFRAME_LOAD_TIMEOUT_MS)

    iframe.onerror = triggerFallback
    iframe.onload = () => {
      window.clearTimeout(loadTimeoutId)
      printDelayTimeoutId = window.setTimeout(() => {
        try {
          const frameWin = iframe.contentWindow
          if (!frameWin) {
            triggerFallback()
            return
          }
          frameWin.addEventListener('afterprint', cleanup, { once: true })
          window.addEventListener('afterprint', cleanup, { once: true })
          afterPrintTimeoutId = window.setTimeout(cleanup, IFRAME_AFTER_PRINT_FALLBACK_MS)
          frameWin.focus()
          frameWin.print()
        } catch {
          triggerFallback()
        }
      }, 100)
    }

    iframe.src = cached.url
    document.body.appendChild(iframe)
  }, [cleanupPrintIframe, error, fetchPdfForOrder, onFallbackHtmlPrint, online, order])

  return {
    hasPdf,
    isLoading,
    isDownloading,
    isSharing,
    isPrinting,
    canShare,
    isOffline: !online,
    error,
    retry,
    downloadPdf,
    sharePdf,
    printPdf,
  }
}
