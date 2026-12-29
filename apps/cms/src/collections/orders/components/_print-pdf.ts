const CLEANUP_AFTER_MS = 60_000
/** Browsers set to download PDFs never fire `load` for the frame. */
const LOAD_TIMEOUT_MS = 5_000

/** Loads the PDF first, so a server error is reported instead of being printed. */
export async function fetchPdf(url: string): Promise<Blob> {
  const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/pdf' } })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(data.error ?? 'دریافت پیش‌فاکتور ممکن نشد.')
  }
  return response.blob()
}

/** Opens the browser print dialog for a PDF through a hidden iframe. */
export function printPdf(pdf: Blob): Promise<void> {
  const url = URL.createObjectURL(pdf)
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.tabIndex = -1
  iframe.style.cssText = 'position:fixed;inset-block-end:0;inset-inline-end:0;width:1px;height:1px;opacity:0;border:0;pointer-events:none'

  const cleanup = () => {
    iframe.remove()
    URL.revokeObjectURL(url)
  }

  return new Promise((resolve, reject) => {
    const fail = () => {
      iframe.onload = null
      cleanup()
      reject(new Error('چاپ مستقیم در این مرورگر ممکن نیست؛ از دکمهٔ «PDF» استفاده کنید.'))
    }
    const loadTimeout = window.setTimeout(fail, LOAD_TIMEOUT_MS)
    iframe.onload = () => {
      window.clearTimeout(loadTimeout)
      try {
        if (!iframe.contentWindow) throw new Error('Print frame is unavailable')
        iframe.contentWindow.focus()
        iframe.contentWindow.print()
        // The dialog may still read the document after print() returns.
        window.setTimeout(cleanup, CLEANUP_AFTER_MS)
        resolve()
      } catch {
        fail()
      }
    }
    iframe.src = url
    document.body.appendChild(iframe)
  })
}

/** Mobile browsers cannot print an embedded PDF; they open it in a tab instead. */
export function canPrintEmbeddedPdf(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  const isIos = /iPhone|iPad|iPod/i.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  return !isIos && !/Android/i.test(nav.userAgent)
}
