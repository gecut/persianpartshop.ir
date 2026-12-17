import QRCode from 'qrcode'
import sharp from 'sharp'
import { LABEL, finder, liquidCell } from './render-label'

/**
 * Text-free 40 x 40 mm label for non-luxury products: red octagonal eyes and black liquid data (as on the
 * premium label), no frame, no caption. A 4 mm print-safe margin on every side; the code fills the rest.
 */
export const COMPACT_LABEL = {
  sizeMm: 40,
  paddingMm: 4, // edge of the sticker -> code, on all four sides
  pixelsPerMm: 40, // 1600 x 1600 px
} as const

type Matrix = { size: number; get(row: number, col: number): number; isReserved(row: number, col: number): boolean }

export interface CompactLabelGeometry {
  sizeMm: number
  codeMm: number
  moduleMm: number
  modules: number
  paddingMm: number
}

export async function renderCompactLabel(url: string): Promise<{ png: Buffer; geometry: CompactLabelGeometry }> {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' })
  const matrix = modules as unknown as Matrix
  const n = matrix.size
  const { sizeMm, paddingMm } = COMPACT_LABEL
  const codeMm = sizeMm - 2 * paddingMm
  const mm = codeMm / n // one module in millimetres
  const total = sizeMm / mm // label size in modules
  const q = paddingMm / mm
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && matrix.get(y, x) === 1
  const eyes: Array<[number, number, number]> = [[0, 0, 0], [n - 7, 0, 90], [0, n - 7, -90]]
  let squares = ''
  let liquid = ''
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (eyes.some(([ex, ey]) => x >= ex && x < ex + 7 && y >= ey && y < ey + 7)) continue
      if (!matrix.isReserved(y, x)) liquid += liquidCell(x, y, on)
      else if (on(x, y)) squares += `<rect x="${x}" y="${y}" width="1" height="1"/>`
    }
  }
  const code = `<g transform="translate(${q} ${q})"><g fill="${LABEL.black}">${squares}<path d="${liquid}"/></g><g color="${LABEL.red}">${eyes.map(([x, y, r]) => finder(x, y, r)).join('')}</g></g>`
  const px = sizeMm * COMPACT_LABEL.pixelsPerMm
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}"><rect width="${total}" height="${total}" fill="white"/>${code}</svg>`
  const png = await sharp(Buffer.from(svg))
    .flatten({ background: 'white' })
    .removeAlpha()
    .withIccProfile('srgb')
    .withMetadata({ density: Math.round(COMPACT_LABEL.pixelsPerMm * 25.4) })
    .png()
    .toBuffer()
  return { png, geometry: { sizeMm, codeMm, moduleMm: mm, modules: n, paddingMm } }
}
