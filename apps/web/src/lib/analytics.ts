// Self-hosted Umami. The script loads only when both env values are set, and every call
// is a no-op until it has loaded, so analytics can never break the app.

export type AnalyticsEvent = 'order-submitted' | 'qr-scanned' | 'offline-downloaded' | 'supply-submitted'

export interface AnalyticsUser {
  id: string
  name: string
  phone: string
  customerType?: string
}

interface UmamiTracker {
  identify(id: string, data: Record<string, string | undefined>): void
  track(event: string): void
}

let pending: AnalyticsUser | null = null

function tracker(): UmamiTracker | undefined {
  return (globalThis as { window?: { umami?: UmamiTracker } }).window?.umami
}

export function loadAnalytics(env: { VITE_UMAMI_URL?: string; VITE_UMAMI_WEBSITE_ID?: string }): void {
  const url = env.VITE_UMAMI_URL?.replace(/\/+$/, '')
  const websiteId = env.VITE_UMAMI_WEBSITE_ID
  if (!url || !websiteId || document.querySelector('script[data-website-id]')) return

  const script = document.createElement('script')
  script.defer = true
  script.src = `${url}/script.js`
  script.dataset.websiteId = websiteId
  script.addEventListener('load', applyPendingIdentity)
  document.head.append(script)
}

/** Sends the last identity set; the script calls this once it has loaded. */
export function applyPendingIdentity(): void {
  if (!pending) return
  try {
    const { id, name, phone, customerType } = pending
    tracker()?.identify(id, { name, phone, customerType })
  } catch { /* Analytics must not affect the app. */ }
}

export function identifyUser(user: AnalyticsUser | null): void {
  pending = user
  applyPendingIdentity()
}

export function trackEvent(name: AnalyticsEvent): void {
  try {
    tracker()?.track(name)
  } catch { /* Analytics must not affect the app. */ }
}
