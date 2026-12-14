import { afterEach, describe, expect, test } from 'bun:test'
import { applyPendingIdentity, identifyUser, trackEvent } from '@/lib/analytics'

const user = { id: '7', name: 'علی', phone: '09120000000', customerType: 'مشتری عادی' }
const host = globalThis as { window?: unknown }
const originalWindow = host.window

function stubUmami() {
  const identified: unknown[][] = []
  const tracked: unknown[][] = []
  host.window = {
    umami: {
      identify: (...args: unknown[]) => { identified.push(args) },
      track: (...args: unknown[]) => { tracked.push(args) },
    },
  }
  return { identified, tracked }
}

afterEach(() => {
  host.window = originalWindow
  identifyUser(null)
})

describe('analytics', () => {
  test('does nothing without the script', () => {
    host.window = {}
    expect(() => { identifyUser(user); trackEvent('order-submitted') }).not.toThrow()
  })

  test('identifies with id and profile data', () => {
    const { identified } = stubUmami()
    identifyUser(user)
    expect(identified).toEqual([['7', { name: 'علی', phone: '09120000000', customerType: 'مشتری عادی' }]])
  })

  test('switching account sends the new identity', () => {
    const { identified } = stubUmami()
    identifyUser(user)
    identifyUser({ id: '8', name: 'مریم', phone: '09130000000' })
    expect(identified.at(-1)?.[0]).toBe('8')
  })

  test('applies an identity set before the script loaded', () => {
    host.window = {}
    identifyUser(user)
    const { identified } = stubUmami()
    applyPendingIdentity()
    expect(identified).toEqual([['7', { name: 'علی', phone: '09120000000', customerType: 'مشتری عادی' }]])
  })

  test('tracks named events', () => {
    const { tracked } = stubUmami()
    trackEvent('qr-scanned')
    expect(tracked).toEqual([['qr-scanned']])
  })

  test('a throwing tracker never escapes', () => {
    host.window = { umami: { identify() { throw new Error('x') }, track() { throw new Error('x') } } }
    expect(() => { identifyUser(user); trackEvent('qr-scanned') }).not.toThrow()
  })
})
