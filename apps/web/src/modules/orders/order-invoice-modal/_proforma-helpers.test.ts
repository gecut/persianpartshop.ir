import { describe, expect, test } from 'bun:test'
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
  shouldShowItemDimension,
} from './_proforma-helpers'

describe('shouldShowItemDimension', () => {
  test('hides dimension when productName already contains it across digit scripts and separators', () => {
    expect(shouldShowItemDimension('کاشی سفید براق ۶۰×۱۲۰', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60×120', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60 x 120', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60*120', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60✕120', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60✖120', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق ٦٠×١٢٠', '۶۰×۱۲۰')).toBe(false)
  })

  test('hides dimension when productName contains reversed height×width ordering', () => {
    expect(shouldShowItemDimension('کاشی سفید براق ۱۲۰×۶۰', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 120x60', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق ١٢٠✖٦٠', '60×120')).toBe(false)
    expect(shouldShowItemDimension('کاشی سفید براق 60×120', '120×60')).toBe(false)
  })

  test('shows dimension for legacy product names that lack dimensions or have partial numeric overlaps', () => {
    expect(shouldShowItemDimension('کاشی ولورا کرم', '60×120')).toBe(true)
    expect(shouldShowItemDimension('کاشی طرح ۱۶×۶۰۰', '6×60')).toBe(true)
    expect(shouldShowItemDimension('کاشی طرح ۱۶۰×۶', '60×6')).toBe(true)
  })

  test('hides missing or placeholder dimensions', () => {
    expect(shouldShowItemDimension('چسب پودری', '')).toBe(false)
    expect(shouldShowItemDimension('چسب پودری', '—')).toBe(false)
    expect(shouldShowItemDimension('چسب پودری', null)).toBe(false)
  })
})

describe('buildProformaFilename & buildProformaPdfUrl', () => {
  test('sanitizes orderNumber and converts Persian digits', () => {
    expect(buildProformaFilename('۱۴۰۵۰۹۰۳۱۷', '12')).toBe('proforma-1405090317.pdf')
    expect(buildProformaFilename('../evil/123', '99')).toBe('proforma-..evil123.pdf')
    expect(buildProformaFilename('---', '42')).toBe('proforma-42.pdf')
  })

  test('builds proforma endpoint URL cleanly', () => {
    expect(buildProformaPdfUrl('https://shop.example.com/', '42')).toBe(
      'https://shop.example.com/api/orders/42/proforma.pdf',
    )
    expect(buildProformaPdfUrl('', '42')).toBe('/api/orders/42/proforma.pdf')
  })
})

describe('isValidPdfBytes & mapProformaHttpError & cancelled statuses', () => {
  test('validates %PDF- magic header', () => {
    expect(isValidPdfBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe(true)
    expect(isValidPdfBytes(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]))).toBe(false)
    expect(isValidPdfBytes(new Uint8Array([0x25, 0x50]))).toBe(false)
  })

  test('maps 401, 404, 409, and 5xx HTTP errors', () => {
    expect(mapProformaHttpError(401).code).toBe('unauthorized')
    expect(mapProformaHttpError(404).code).toBe('not_found')
    expect(mapProformaHttpError(409, 'سفارش لغو شده').code).toBe('cancelled')
    expect(mapProformaHttpError(409, 'سفارش لغو شده').message).toBe('سفارش لغو شده')
    expect(mapProformaHttpError(502).code).toBe('server_error')
  })

  test('identifies cancelled order statuses', () => {
    expect(isCancelledOrderStatus('cancelled_by_customer')).toBe(true)
    expect(isCancelledOrderStatus('cancelled')).toBe(true)
    expect(isCancelledOrderStatus('pending')).toBe(false)
  })
})

describe('device & action strategy helpers', () => {
  test('detects iOS, iPadOS desktop UA, Android, and standalone PWA', () => {
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' })).toBe(true)
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe(false)
    expect(isAndroidDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' })).toBe(true)
    expect(isStandalonePwa(undefined, { standalone: true })).toBe(true)
    expect(
      isStandalonePwa({ matchMedia: (q) => ({ matches: q === '(display-mode: standalone)' }) }),
    ).toBe(true)
  })

  test('routes download and print strategies cleanly across platforms', () => {
    expect(resolveDownloadStrategy({ isIos: true, isStandalone: true })).toBe('open-blob')
    expect(resolveDownloadStrategy({ isIos: false, isStandalone: false })).toBe('anchor-download')

    expect(
      resolvePrintStrategy({
        isOnline: true,
        hasPdfBlob: true,
        isIos: false,
        isAndroid: false,
        isStandalone: false,
      }),
    ).toBe('iframe-pdf')

    expect(
      resolvePrintStrategy({
        isOnline: false,
        hasPdfBlob: true,
        isIos: false,
        isAndroid: false,
        isStandalone: false,
      }),
    ).toBe('html-fallback')

    expect(
      resolvePrintStrategy({
        isOnline: true,
        hasPdfBlob: false,
        isIos: false,
        isAndroid: false,
        isStandalone: false,
      }),
    ).toBe('html-fallback')

    expect(
      resolvePrintStrategy({
        isOnline: true,
        hasPdfBlob: true,
        isIos: true,
        isAndroid: false,
        isStandalone: false,
      }),
    ).toBe('html-fallback')
  })
})
