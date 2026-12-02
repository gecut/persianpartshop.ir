const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'] as const
const TEENS = [
  'ده',
  'یازده',
  'دوازده',
  'سیزده',
  'چهارده',
  'پانزده',
  'شانزده',
  'هفده',
  'هجده',
  'نوزده',
] as const
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'] as const
const HUNDREDS = [
  '',
  'صد',
  'دویست',
  'سیصد',
  'چهارصد',
  'پانصد',
  'ششصد',
  'هفتصد',
  'هشتصد',
  'نهصد',
] as const
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوادریلیون'] as const

function threeDigitToWords(num: number): string {
  const parts: string[] = []
  const hundreds = Math.floor(num / 100)
  const remainder = num % 100

  const hundredsWord = HUNDREDS[hundreds]
  if (hundredsWord) {
    parts.push(hundredsWord)
  }

  if (remainder >= 10 && remainder <= 19) {
    const teenWord = TEENS[remainder - 10]
    if (teenWord) {
      parts.push(teenWord)
    }
  } else {
    const tens = Math.floor(remainder / 10)
    const ones = remainder % 10
    const tensWord = TENS[tens]
    const onesWord = ONES[ones]
    if (tensWord) parts.push(tensWord)
    if (onesWord) parts.push(onesWord)
  }

  return parts.join(' و ')
}

/**
 * Converts a non-negative Toman amount into Persian words.
 * Non-integer finite values are rounded to the nearest integer.
 */
export function tomanToWords(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(`Expected a non-negative finite number, got ${amount}`)
  }

  const rounded = Math.round(amount)
  if (!Number.isSafeInteger(rounded)) {
    throw new RangeError(`Amount exceeds safe integer range: ${amount}`)
  }

  if (rounded === 0) {
    return 'صفر تومان'
  }

  const groups: string[] = []
  let remaining = rounded
  let scaleIndex = 0

  while (remaining > 0) {
    const group = remaining % 1000
    if (group > 0) {
      const words = threeDigitToWords(group)
      const scale = SCALES[scaleIndex]
      if (scaleIndex >= SCALES.length) {
        throw new RangeError(`Amount exceeds supported scale: ${amount}`)
      }
      groups.unshift(scale ? `${words} ${scale}` : words)
    }
    remaining = Math.floor(remaining / 1000)
    scaleIndex++
  }

  return `${groups.join(' و ')} تومان`
}
