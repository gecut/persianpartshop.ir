import { randomInt } from 'node:crypto'
import { TOKEN_ALPHABET, TOKEN_LENGTH } from './_token-format'

export { TOKEN_ALPHABET, TOKEN_LENGTH, normalizeToken } from './_token-format'

export function generateToken(random: (max: number) => number = (max) => randomInt(max)): string {
  let token = ''
  for (let i = 0; i < TOKEN_LENGTH; i++) token += TOKEN_ALPHABET[random(TOKEN_ALPHABET.length)] ?? 'A'
  return token
}
