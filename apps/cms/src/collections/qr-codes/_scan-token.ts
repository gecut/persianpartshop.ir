import { normalizeToken } from './_token-format'

// Printed labels encode `${catalogOrigin}/Q/${token}` in upper case (see
// modules/qr-label/label-url.ts). Accept that URL, a bare `/Q/TOKEN` path, or
// a typed token; anything else is not one of our labels.
const LABEL_PATH = /\/Q\/([A-Z0-9]{8})(?=[/?#]|$)/i

export function extractScanToken(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  const fromPath = LABEL_PATH.exec(trimmed)?.[1]
  return normalizeToken(fromPath ?? trimmed)
}
