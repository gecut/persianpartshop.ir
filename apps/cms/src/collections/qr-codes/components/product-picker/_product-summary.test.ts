import assert from 'node:assert/strict'
import test from 'node:test'
import { productSearchParams, summarizeProduct } from './_product-summary'

test('summarizeProduct splits the computed name into title and chips', () => {
  const summary = summarizeProduct({
    id: 7,
    name: 'آلیا',
    fullName: 'آلیا طوسی مات پانچ ۱۲۰×۶۰ ۱۱ میلی‌متر',
    sku: 'SK-7',
    productType: 'tile',
    color: 'طوسی',
    glaze: 'matte_punch',
    grade: 'grade_1',
    thicknessMm: 11,
    inventorySqm: 125.8,
    brand: { id: 2, name: 'سارا کاشی سپاهان' },
    dimension: { id: 3, name: '۱۲۰×۶۰' },
    cover: { id: 9, url: '/media/a.jpg', alt: 'آلیا', sizes: { galleryThumb: { url: '/media/a-256.webp' } } },
  })
  assert.equal(summary.title, 'آلیا')
  assert.equal(summary.fullName, 'آلیا طوسی مات پانچ ۱۲۰×۶۰ ۱۱ میلی‌متر')
  assert.deepEqual(summary.chips, ['طوسی', 'مات پانچ', '۱۲۰×۶۰', '۱۱ میلی‌متر', 'درجه ۱'])
  assert.equal(summary.brand, 'سارا کاشی سپاهان')
  assert.equal(summary.stock, '۱۲۵ متر')
  assert.equal(summary.thumbUrl, '/media/a-256.webp')
  assert.equal(summary.isActive, true)
})

test('summarizeProduct tolerates unpopulated relations and non-tile products', () => {
  const summary = summarizeProduct({
    id: 8, name: 'چسب کاشی', fullName: 'چسب کاشی', sku: '', productType: 'other',
    color: 'سفید', isActive: false, inventorySqm: 40, brand: 2, dimension: 3, cover: 9,
  })
  assert.deepEqual(summary.chips, [])
  assert.equal(summary.brand, null)
  assert.equal(summary.sku, null)
  assert.equal(summary.stock, null)
  assert.equal(summary.thumbUrl, null)
  assert.equal(summary.isActive, false)
})

test('productSearchParams searches Persian-digit names and SKU', () => {
  const params = productSearchParams('آلیا 60')
  assert.equal(params.get('where[or][0][fullName][like]'), 'آلیا 60')
  assert.equal(params.get('where[or][1][fullName][like]'), 'آلیا ۶۰')
  assert.equal(params.get('where[or][2][sku][like]'), 'آلیا 60')
  assert.equal(params.get('sort'), 'fullName')
})

test('productSearchParams lists recent products for an empty query', () => {
  const params = productSearchParams('  ')
  assert.equal(params.get('sort'), '-updatedAt')
  assert.equal([...params.keys()].some((key) => key.startsWith('where')), false)
})
