import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTypstDocument,
  escapeTypstString,
  renderProformaPdf,
  shouldAppendDimension,
  type ProformaOrderInput,
} from './render-proforma'
import { tomanToWords } from './toman-words'

const A5_WIDTH_PT = 419.53
const A5_HEIGHT_PT = 595.28
const PT_TOLERANCE = 0.1

function extractMediaBoxes(pdf: Uint8Array): Array<{ width: number; height: number }> {
  const text = Buffer.from(pdf).toString('latin1')
  const matches = [...text.matchAll(/\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/g)]
  return matches.map((match) => {
    const x1 = Number(match[1])
    const y1 = Number(match[2])
    const x2 = Number(match[3])
    const y2 = Number(match[4])
    return {
      width: x2 - x1,
      height: y2 - y1,
    }
  })
}

function assertValidA5PortraitPdf(pdf: Uint8Array, expectedMinPages = 1): Array<{ width: number; height: number }> {
  assert.ok(pdf instanceof Uint8Array)
  assert.ok(pdf.byteLength > 1000, 'PDF output should be non-trivial')
  const header = Buffer.from(pdf.subarray(0, 5)).toString('latin1')
  assert.equal(header, '%PDF-')

  const rawText = Buffer.from(pdf).toString('latin1')
  assert.ok(rawText.includes('Vazirmatn'), 'Expected Vazirmatn font embedded in PDF')

  const boxes = extractMediaBoxes(pdf)
  assert.ok(
    boxes.length >= expectedMinPages,
    `Expected at least ${expectedMinPages} page(s), found ${boxes.length}`,
  )

  for (const box of boxes) {
    assert.ok(
      Math.abs(box.width - A5_WIDTH_PT) <= PT_TOLERANCE,
      `Expected A5 width ~${A5_WIDTH_PT}pt, got ${box.width}pt`,
    )
    assert.ok(
      Math.abs(box.height - A5_HEIGHT_PT) <= PT_TOLERANCE,
      `Expected A5 height ~${A5_HEIGHT_PT}pt, got ${box.height}pt`,
    )
    assert.ok(box.height > box.width, 'Expected portrait orientation (height > width)')
  }

  return boxes
}

test('tomanToWords formats zero, units, millions, billions, trillions, rounding, and guards negatives', () => {
  assert.equal(tomanToWords(0), 'صفر تومان')
  assert.equal(tomanToWords(-0), 'صفر تومان')
  assert.equal(tomanToWords(15), 'پانزده تومان')
  assert.equal(tomanToWords(320), 'سیصد و بیست تومان')
  assert.equal(tomanToWords(1_000), 'یک هزار تومان')
  assert.equal(
    tomanToWords(42_032_600),
    'چهل و دو میلیون و سی و دو هزار و ششصد تومان',
  )
  assert.equal(tomanToWords(1_500_000_000), 'یک میلیارد و پانصد میلیون تومان')
  assert.equal(tomanToWords(1_000_000_000_000), 'یک تریلیون تومان')
  assert.equal(
    tomanToWords(12_345_678_901_234),
    'دوازده تریلیون و سیصد و چهل و پنج میلیارد و ششصد و هفتاد و هشت میلیون و نهصد و یک هزار و دویست و سی و چهار تومان',
  )

  // Rounding positive finite decimals
  assert.equal(tomanToWords(123.6), 'صد و بیست و چهار تومان')
  assert.equal(tomanToWords(123.4), 'صد و بیست و سه تومان')

  // Negative & non-finite guards
  assert.throws(() => tomanToWords(-1), RangeError)
  assert.throws(() => tomanToWords(-0.01), RangeError)
  assert.throws(() => tomanToWords(Number.NaN), RangeError)
  assert.throws(() => tomanToWords(Number.POSITIVE_INFINITY), RangeError)
  assert.throws(() => tomanToWords(Number.NEGATIVE_INFINITY), RangeError)
})

test('escapeTypstString neutralizes Typst markup/code characters and strips control chars', () => {
  const input = '#panic("x") $1+1$ [raw] \\ " <label> @ref *bold* _em_ `code` ~tilde~\u0000\u0007'
  const escaped = escapeTypstString(input)
  assert.ok(!escaped.includes('\u0000'))
  assert.ok(!escaped.includes('\u0007'))
  assert.ok(escaped.includes('\\#panic'))
  assert.ok(escaped.includes('\\$1\\+1\\$'))
  assert.ok(escaped.includes('\\[raw\\]'))
  assert.ok(escaped.includes('\\<label\\>'))
  assert.ok(escaped.includes('\\@ref'))
  assert.ok(escaped.includes('\\*bold\\*'))
  assert.ok(escaped.includes('\\_em\\_'))
  assert.ok(escaped.includes('\\`code\\`'))
  assert.ok(escaped.includes('\\~tilde\\~'))
})

test('shouldAppendDimension avoids duplicating dimensions already present in fullName', () => {
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش ۶۰×۱۲۰', '60×120'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش ۱۲۰×۶۰', '60×120'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش 120x60', '60×120'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش 60✖120', '60×120'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش 60x120', '۶۰ × ۱۲۰'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش ۶۰ * ۱۲۰', '60×120'), false)
  assert.equal(shouldAppendDimension('سرامیک کلکته گلد پولیش ۶۰ ✕ ۱۲۰', '60×120'), false)
  assert.equal(shouldAppendDimension('کاشی طرح ۱۶×۶۰۰', '۶×۶۰'), true)
  assert.equal(shouldAppendDimension('کاشی طرح ۱۶۰×۶۰', '۶۰×۶۰'), true)
  assert.equal(shouldAppendDimension('کاشی دیواری مرمر سفید', '30×90'), true)
  assert.equal(shouldAppendDimension('کاشی دیواری مرمر سفید', '—'), false)
  assert.equal(shouldAppendDimension('کاشی دیواری مرمر سفید', '-'), false)
  assert.equal(shouldAppendDimension('کاشی دیواری مرمر سفید', null), false)
  assert.equal(shouldAppendDimension('کاشی دیواری مرمر سفید', '   '), false)
})

test('renders 2-item order onto 1 A5 portrait page with dimension deduplication', async () => {
  const order: ProformaOrderInput = {
    orderNumber: 'PP-1405-1002',
    createdAt: '2026-11-24T09:42:00.000Z',
    buyer: {
      fullName: 'علی رضایی',
      phone: '09123456789',
      companyName: 'پخش کاشی و سرامیک آفتاب',
    },
    items: [
      {
        // Dimension already present inside fullName -> should NOT duplicate
        productName: 'سرامیک کلکته گلد پولیش ۶۰×۱۲۰',
        productType: 'tile',
        dimension: '60×120',
        cartonsPerPallet: 36,
        cartonCount: 40,
        deliverableArea: 57.6,
        unitPrice: 680_000,
        totalPrice: 39_168_000,
      },
      {
        // Legacy order without dimension in productName -> should append dimension
        productName: 'کاشی دیواری مرمر سفید',
        productType: 'tile',
        dimension: '30×90',
        grade: 'درجه ۱',
        cartonsPerPallet: 48,
        cartonCount: 20,
        deliverableArea: 21.6,
        unitPrice: 420_000,
        totalPrice: 9_072_000,
      },
    ],
    subtotal: 48_240_000,
    discountAmount: 1_240_000,
    taxAmount: 4_230_000,
    finalTotal: 51_230_000,
  }

  const pdf = await renderProformaPdf(order)
  const boxes = assertValidA5PortraitPdf(pdf, 1)
  assert.equal(boxes.length, 1)
})

test('renders 30-item order across multiple A5 portrait pages', async () => {
  const items = Array.from({ length: 30 }, (_, index) => ({
    productName: `سرامیک طرح سنگ شماره ${index + 1} مات ۶۰×۱۲۰`,
    productType: 'tile' as const,
    dimension: '۶۰×۱۲۰',
    cartonsPerPallet: 32,
    cartonCount: 10 + (index % 5),
    deliverableArea: 14.4 + index * 0.5,
    unitPrice: 450_000,
    totalPrice: Math.round((14.4 + index * 0.5) * 450_000),
  }))

  const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0)

  const order: ProformaOrderInput = {
    orderNumber: 'PP-1405-3030',
    createdAt: '2026-11-24T09:42:00.000Z',
    buyer: {
      fullName: 'شرکت ساختمانی پارس',
      phone: '09120001122',
      companyName: 'گروه معماری پارس',
    },
    items,
    subtotal,
    discountAmount: 0,
    taxAmount: 0,
    finalTotal: subtotal,
  }

  const pdf = await renderProformaPdf(order)
  assertValidA5PortraitPdf(pdf, 2)
})

test('renders safely with adversarial Typst injection payloads and other-type items', async () => {
  const adversarial = '#panic("x") $1+1$ [raw] \\ " <label> @ref *bold* _em_ `code` ~tilde~ // /*'

  const order: ProformaOrderInput = {
    orderNumber: `PP-${adversarial}`,
    createdAt: '2026-11-24T09:42:00.000Z',
    buyer: {
      fullName: `خریدار ${adversarial}`,
      phone: null,
      companyName: adversarial,
    },
    items: [
      {
        productName: `چسب پودری ${adversarial}`,
        productType: 'other',
        unit: 'bag',
        cartonCount: 15,
        deliverableArea: 15,
        unitPrice: 185_000,
        totalPrice: 2_775_000,
      },
    ],
    subtotal: 2_775_000,
    discountAmount: null,
    taxAmount: null,
    finalTotal: 2_775_000,
  }

  const pdf = await renderProformaPdf(order)
  assertValidA5PortraitPdf(pdf, 1)
})

const makeOrder = (itemCount: number, overrides: Partial<ProformaOrderInput> = {}): ProformaOrderInput => ({
  orderNumber: '1042',
  createdAt: '2026-12-30T11:00:00.000Z',
  buyer: { fullName: 'کامران سهرابی', phone: '09131234567', companyName: 'شرکت ساختمانی آرمان بنا' },
  items: Array.from({ length: itemCount }, () => ({
    productName: 'کالاکاتا گلد سفید پولیش ۶۰×۱۲۰',
    productType: 'tile',
    grade: 'درجه ۱',
    cartonsPerPallet: 36,
    cartonCount: 70,
    deliverableArea: 100.8,
    unitPrice: 685_000,
    totalPrice: 69_048_000,
  })),
  subtotal: 69_048_000 * itemCount,
  finalTotal: 69_048_000 * itemCount,
  ...overrides,
})

test('states that the proforma is informational and has no signature box', () => {
  const source = buildTypstDocument(makeOrder(1))
  assert.ok(source.includes('ارزش قانونی ندارد'))
  assert.ok(source.includes('در ساعات کاری با واحد فروش تماس بگیرید'))
  assert.ok(!source.includes('مهر و امضا'))
})

test('shows Tehran issue date and a 24-hour price validity', () => {
  const source = buildTypstDocument(makeOrder(1))
  assert.ok(source.includes('۹ دی ۱۴۰۵'))
  assert.ok(source.includes('۱۰ دی ۱۴۰۵'))
  assert.ok(source.includes('۱۴:۳۰'))
})

test('lists the subtotal only when a discount or tax changes the payable amount', () => {
  const plain = buildTypstDocument(makeOrder(1))
  for (const label of ['جمع کالاها', 'تخفیف', 'مالیات']) assert.ok(!plain.includes(label), label)

  const discounted = buildTypstDocument(makeOrder(1, { discountAmount: 1_000_000 }))
  assert.ok(discounted.includes('جمع کالاها'))
  assert.ok(discounted.includes('تخفیف'))
  assert.ok(!discounted.includes('مالیات'))
})

test('does not repeat the package count for non-tile units', () => {
  const adhesive = { productName: 'چسب کاشی', productType: 'other', unit: 'bag', cartonCount: 45, deliverableArea: 45, unitPrice: 185_000, totalPrice: 8_325_000 }
  const source = buildTypstDocument(makeOrder(0, { items: [adhesive] }))
  assert.equal(source.split('"۴۵"').length - 1, 1)
})

test('keeps a 16-item order with discount and tax on two pages', async () => {
  const pdf = await renderProformaPdf(makeOrder(16, { discountAmount: 25_000_000, taxAmount: 100_000_000 }))
  assert.equal(assertValidA5PortraitPdf(pdf).length, 2)
})
