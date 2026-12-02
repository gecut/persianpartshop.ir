export type ProformaErrorCode =
  | 'offline'
  | 'unauthorized'
  | 'not_found'
  | 'cancelled'
  | 'invalid_pdf'
  | 'server_error'

export interface ProformaErrorInfo {
  code: ProformaErrorCode
  message: string
}

const CANCELLED_STATUSES = new Set([
  'cancel',
  'cancelled',
  'cancelled_by_customer',
  'cancelled_by_admin',
])

export function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (char) => String(char.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (char) => String(char.charCodeAt(0) - 0x0660))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeDimensionText(value: string): string {
  return toAsciiDigits(value)
    .toLowerCase()
    .replace(/(\d)\s*[×✕✖*x]\s*(?=\d)/g, '$1x')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Returns true only when `dimension` is meaningful and is not already included
 * in `productName` (handling width×height or height×width across Persian,
 * Arabic, and Latin digits plus x/×/* /✕/✖).
 */
export function shouldShowItemDimension(
  productName: string,
  dimension: string | null | undefined,
): boolean {
  const trimmedDimension = dimension?.trim() ?? ''
  if (!trimmedDimension || trimmedDimension === '—' || trimmedDimension === '-') {
    return false
  }

  const normalizedDimension = normalizeDimensionText(trimmedDimension)
  if (!normalizedDimension) {
    return false
  }

  const normalizedName = normalizeDimensionText(productName)
  if (!normalizedName) {
    return true
  }

  const candidates = new Set<string>([normalizedDimension])
  const pairMatch = normalizedDimension.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/)
  if (pairMatch) {
    candidates.add(`${pairMatch[2]}x${pairMatch[1]}`)
  }

  for (const candidate of candidates) {
    const boundaryPattern = new RegExp(
      `(?:^|\\D)${escapeRegExp(candidate)}(?:\\D|$)`,
    )
    if (boundaryPattern.test(normalizedName)) {
      return false
    }
  }

  return true
}

export function isCancelledOrderStatus(status: string | null | undefined): boolean {
  return typeof status === 'string' && CANCELLED_STATUSES.has(status)
}

export function buildProformaFilename(
  orderNumber: string | number | undefined,
  orderId: string,
): string {
  const raw = toAsciiDigits(String(orderNumber ?? orderId ?? 'order')).trim()
  const sanitized = raw.replace(/[^A-Za-z0-9._-]/g, '')
  const fallbackRaw = toAsciiDigits(String(orderId ?? 'order')).replace(/[^A-Za-z0-9._-]/g, '')
  const fallback = /[A-Za-z0-9]/.test(fallbackRaw) ? fallbackRaw : 'order'
  const safeOrderNumber = /[A-Za-z0-9]/.test(sanitized) ? sanitized : fallback
  return `proforma-${safeOrderNumber}.pdf`
}

export function buildProformaPdfUrl(apiBaseUrl: string, orderId: string): string {
  const cleanBase = apiBaseUrl.trim().replace(/\/+$/, '')
  const path = `/api/orders/${encodeURIComponent(orderId)}/proforma.pdf`
  return cleanBase ? `${cleanBase}${path}` : path
}

export function isValidPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  )
}

export function mapProformaHttpError(
  status: number,
  serverMessage?: string | null,
): ProformaErrorInfo {
  const cleanedMessage = serverMessage?.trim() || null

  if (status === 401 || status === 403) {
    return {
      code: 'unauthorized',
      message:
        cleanedMessage ?? 'نشست کاربری معتبر نیست. لطفاً دوباره وارد حساب کاربری شوید.',
    }
  }

  if (status === 404) {
    return {
      code: 'not_found',
      message: cleanedMessage ?? 'سفارش یا پیش‌فاکتور مورد نظر یافت نشد.',
    }
  }

  if (status === 409) {
    return {
      code: 'cancelled',
      message:
        cleanedMessage ?? 'امکان صدور پیش‌فاکتور برای سفارش لغوشده وجود ندارد.',
    }
  }

  return {
    code: 'server_error',
    message:
      cleanedMessage ??
      'دریافت فایل PDF از سرور انجام نشد. می‌توانید از چاپ صفحه استفاده کنید.',
  }
}

export interface NavigatorLike {
  userAgent?: string
  platform?: string
  maxTouchPoints?: number
  standalone?: boolean
}

export interface WindowMatchMediaLike {
  matchMedia?: (query: string) => { matches: boolean }
}

export function isIosDevice(nav?: NavigatorLike | null): boolean {
  if (!nav) return false
  const ua = nav.userAgent ?? ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1
}

export function isAndroidDevice(nav?: Pick<NavigatorLike, 'userAgent'> | null): boolean {
  if (!nav) return false
  return /Android/i.test(nav.userAgent ?? '')
}

export function isStandalonePwa(
  win?: WindowMatchMediaLike | null,
  nav?: Pick<NavigatorLike, 'standalone'> | null,
): boolean {
  if (nav?.standalone === true) return true
  try {
    return Boolean(win?.matchMedia?.('(display-mode: standalone)').matches)
  } catch {
    return false
  }
}

export function resolveDownloadStrategy(env: {
  isIos: boolean
  isStandalone: boolean
}): 'open-blob' | 'anchor-download' {
  if (env.isIos) return 'open-blob'
  return 'anchor-download'
}

export function resolvePrintStrategy(env: {
  isOnline: boolean
  hasPdfBlob: boolean
  isIos: boolean
  isAndroid: boolean
  isStandalone: boolean
}): 'iframe-pdf' | 'html-fallback' {
  if (!env.isOnline || !env.hasPdfBlob || env.isIos || env.isAndroid || env.isStandalone) {
    return 'html-fallback'
  }
  return 'iframe-pdf'
}
