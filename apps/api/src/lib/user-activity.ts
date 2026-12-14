// Reports customer logins and activity to the CMS. Tracking must never slow or fail a
// customer request, so every report is fire-and-forget.

const seenIntervalMs = 60 * 60 * 1000

/** True when the stored last activity is missing, unreadable, or at least an hour old. */
export function shouldRecordSeen(lastSeenAt: string | null | undefined, now: number): boolean {
  if (!lastSeenAt) return true
  const seen = Date.parse(lastSeenAt)
  return Number.isNaN(seen) || now - seen >= seenIntervalMs
}

// Last report sent per user. Success moves the stored lastSeenAt forward, but a failing
// CMS would otherwise get a retry on every request; this holds retries to one an hour.
const lastAttempt = new Map<string, number>()

export function recordUserActivity(userId: string | number, options: { login?: boolean } = {}): void {
  const key = String(userId)
  const now = Date.now()
  if (!options.login && now - (lastAttempt.get(key) ?? 0) < seenIntervalMs) return
  lastAttempt.set(key, now)

  const cmsUrl = process.env.CMS_API_URL || `${(process.env.CMS_URL || 'http://localhost:5174').replace(/\/+$/, '')}/api`
  const apiKey = process.env.CMS_API_KEY || 'persianpart_dev_api_key_2026'
  const body = options.login ? { userId: Number(userId), login: true } : { userId: Number(userId) }

  void (async () => {
    try {
      const response = await fetch(`${cmsUrl}/user-activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `admins API-Key ${apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) console.error('[user-activity]', response.status)
    } catch (error) {
      console.error('[user-activity]', error)
    }
  })()
}
