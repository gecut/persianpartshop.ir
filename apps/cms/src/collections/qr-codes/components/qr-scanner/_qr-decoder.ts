// Decodes one frame. Uses the native BarcodeDetector where the browser has it
// (Chrome/Android, Safari 17+ on some builds) and falls back to jsQR, which is
// loaded on first use so it never weighs on admin pages that do not scan.

type Source = HTMLVideoElement | HTMLCanvasElement | ImageBitmap

interface NativeDetector {
  detect(source: Source): Promise<Array<{ rawValue: string }>>
}

interface NativeDetectorConstructor {
  new (options: { formats: string[] }): NativeDetector
  getSupportedFormats?: () => Promise<string[]>
}

export type FrameDecoder = (source: Source, width: number, height: number) => Promise<string | null>

const MAX_EDGE = 720

async function nativeDecoder(): Promise<FrameDecoder | null> {
  const Ctor = (globalThis as { BarcodeDetector?: NativeDetectorConstructor }).BarcodeDetector
  if (!Ctor) return null
  try {
    const formats = (await Ctor.getSupportedFormats?.()) ?? ['qr_code']
    if (!formats.includes('qr_code')) return null
    const detector = new Ctor({ formats: ['qr_code'] })
    return async (source) => {
      const codes = await detector.detect(source)
      return codes[0]?.rawValue ?? null
    }
  } catch {
    return null
  }
}

async function jsQrDecoder(): Promise<FrameDecoder> {
  const { default: jsQR } = await import('jsqr')
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('canvas-unavailable')
  return async (source, width, height) => {
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' })?.data ?? null
  }
}

export async function createFrameDecoder(): Promise<FrameDecoder> {
  return (await nativeDecoder()) ?? (await jsQrDecoder())
}
