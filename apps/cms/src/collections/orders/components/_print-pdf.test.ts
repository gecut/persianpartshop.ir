import assert from 'node:assert/strict'
import test from 'node:test'
import { canPrintEmbeddedPdf } from './_print-pdf'

test('mobile browsers open the proforma in a tab instead of printing it embedded', () => {
  const nav = (userAgent: string, platform = '', maxTouchPoints = 0) => ({ userAgent, platform, maxTouchPoints })
  assert.equal(canPrintEmbeddedPdf(nav('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', 'Win32')), true)
  assert.equal(canPrintEmbeddedPdf(nav('Mozilla/5.0 (Macintosh) Safari', 'MacIntel')), true)
  assert.equal(canPrintEmbeddedPdf(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')), false)
  // iPadOS reports itself as a Mac with touch points.
  assert.equal(canPrintEmbeddedPdf(nav('Mozilla/5.0 (Macintosh) Safari', 'MacIntel', 5)), false)
  assert.equal(canPrintEmbeddedPdf(nav('Mozilla/5.0 (Linux; Android 15) Chrome/140')), false)
})
