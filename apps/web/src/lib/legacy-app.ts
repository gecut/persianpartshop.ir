// The previous PWA ran on the same origin. These helpers retire what it left behind
// without touching this app's own state.

const ownKeyPrefix = 'persianpart_'
const cleanupMarker = `${ownKeyPrefix}legacy_cleared_v1`

const legacyRoutes: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/(?:user|settings|support)\/?$/, '/account'],
  [/^\/sign-in\/?$/, '/login'],
  [/^\/(?:new|products|users)\/?$/, '/product'],
  [/^\/list\/[^/]+\/?$/, '/orders'],
  // Old order pages were /<mongo id>; their ids do not exist in the new system.
  [/^\/[a-f0-9]{24}\/?$/i, '/orders'],
]

/** Maps a path of the previous app to its page in this app, or null when it is not a legacy path. */
export function legacyRedirectPath(pathname: string): string | null {
  for (const [pattern, target] of legacyRoutes) {
    if (pattern.test(pathname)) return target
  }
  return null
}

/**
 * Removes every key the previous app wrote, once per browser. This app's keys all start
 * with `persianpart_`, so only keys outside that prefix are removed.
 */
export function clearLegacyStorage(storage: Storage): void {
  if (storage.getItem(cleanupMarker) !== null) return

  const legacyKeys: string[] = []
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (key !== null && !key.startsWith(ownKeyPrefix)) legacyKeys.push(key)
  }
  for (const key of legacyKeys) storage.removeItem(key)
  storage.setItem(cleanupMarker, '1')
}

/** Runs before the router starts, so legacy URLs land on their new page. */
export function retireLegacyApp(): void {
  try {
    clearLegacyStorage(window.localStorage)
  } catch { /* Storage may be unavailable; the old keys are harmless. */ }

  const target = legacyRedirectPath(window.location.pathname)
  if (target !== null) window.history.replaceState(window.history.state, '', target)
}
