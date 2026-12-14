import { describe, expect, test } from 'bun:test'
import { recordUserActivity, shouldRecordSeen } from './user-activity'

const now = Date.parse('2026-12-14T10:00:00.000Z')

describe('shouldRecordSeen', () => {
  test('records when never seen or unparsable', () => {
    expect(shouldRecordSeen(undefined, now)).toBe(true)
    expect(shouldRecordSeen(null, now)).toBe(true)
    expect(shouldRecordSeen('not a date', now)).toBe(true)
  })

  test('records only after an hour', () => {
    expect(shouldRecordSeen('2026-12-14T09:00:01.000Z', now)).toBe(false)
    expect(shouldRecordSeen('2026-12-14T09:00:00.000Z', now)).toBe(true)
  })
})

describe('recordUserActivity', () => {
  test('returns at once and swallows CMS failure', async () => {
    const original = globalThis.fetch
    const originalError = console.error
    let body: unknown
    let url = ''
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      url = String(input)
      body = JSON.parse(String(init?.body))
      throw new Error('down')
    }) as unknown as typeof fetch
    console.error = () => {}
    try {
      expect(recordUserActivity('7', { login: true })).toBeUndefined()
      await Bun.sleep(0)
      expect(url.endsWith('/user-activity')).toBe(true)
      expect(body).toEqual({ userId: 7, login: true })
    } finally {
      globalThis.fetch = original
      console.error = originalError
    }
  })
})

describe('recordUserActivity backoff', () => {
  test('a failing activity report is not retried within the hour', async () => {
    const original = globalThis.fetch
    const originalError = console.error
    let calls = 0
    globalThis.fetch = (async () => { calls++; throw new Error('down') }) as unknown as typeof fetch
    console.error = () => {}
    try {
      recordUserActivity(42)
      recordUserActivity(42)
      await Bun.sleep(0)
      expect(calls).toBe(1)
      recordUserActivity(42, { login: true })
      await Bun.sleep(0)
      expect(calls).toBe(2)
    } finally {
      globalThis.fetch = original
      console.error = originalError
    }
  })
})
