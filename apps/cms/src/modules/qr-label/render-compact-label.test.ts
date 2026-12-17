import assert from 'node:assert/strict'
import test from 'node:test'
import jsQR from 'jsqr'
import sharp from 'sharp'
import { renderCompactLabel } from './render-compact-label'
import { parseLabelVariant } from './label-variant'

const url = 'HTTPS://CATALOG.PERSIANPARTSHOP.IR/Q/K7XP2MQA'

test('compact label is a 40 x 40 mm opaque sRGB square with a 32 mm code and 4 mm margin', async () => {
  const { png, geometry } = await renderCompactLabel(url)
  const meta = await sharp(png).metadata()
  assert.equal(meta.width, meta.height)
  assert.equal(meta.width, 1600)
  assert.equal(geometry.sizeMm, 40)
  assert.equal(geometry.codeMm, 32)
  assert.equal(meta.hasAlpha, false)
  assert.equal(meta.space, 'srgb')
})

test('compact label decodes to exactly the input URL, also when shrunk', async () => {
  const { png } = await renderCompactLabel(url)
  for (const width of [800, 400, 240]) {
    const { data, info } = await sharp(png).resize(width).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const decoded = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height)
    assert.equal(decoded?.data, url, `width ${width}`)
  }
})

test('parseLabelVariant defaults to premium and rejects unknown values', () => {
  assert.equal(parseLabelVariant(undefined), 'premium')
  assert.equal(parseLabelVariant('compact'), 'compact')
  assert.equal(parseLabelVariant('x'), null)
})

test('the outer 4 mm margin on every side is pure white and ink reaches its edge', async () => {
  const { png } = await renderCompactLabel(url)
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  const margin = 4 * 40
  const isInk = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels
    return data[i]! < 250 || data[i + 1]! < 250 || data[i + 2]! < 250
  }
  let minX = info.width, minY = info.height, maxX = 0, maxY = 0
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (isInk(x, y)) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y) }
  assert.equal(minX, margin)
  assert.equal(minY, margin)
  assert.equal(maxX, info.width - margin - 1)
  assert.equal(maxY, info.height - margin - 1)
})
