// Client-safe token rules (no node imports): shared by the server hooks in
// `_token.ts` and by the admin QR scanner.
export const TOKEN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const TOKEN_LENGTH = 8
const TOKEN_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/

export function normalizeToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const token = raw.trim().toUpperCase()
  return TOKEN_PATTERN.test(token) ? token : null
}
