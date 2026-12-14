import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activityPatch } from './user-activity.endpoint'

const now = new Date('2026-12-14T10:00:00.000Z')

test('activityPatch sets lastSeenAt only for activity', () => {
  assert.deepEqual(activityPatch({ userId: 7 }, now), { userId: 7, data: { lastSeenAt: now.toISOString() } })
})

test('activityPatch sets both fields on login', () => {
  assert.deepEqual(activityPatch({ userId: 7, login: true }, now), {
    userId: 7,
    data: { lastSeenAt: now.toISOString(), lastLoginAt: now.toISOString() },
  })
})

test('activityPatch rejects bad bodies', () => {
  for (const body of [null, {}, { userId: 0 }, { userId: -1 }, { userId: '7' }, { userId: 1.5 }, { userId: 7, login: 'yes' }]) {
    assert.equal(activityPatch(body, now), null)
  }
})
