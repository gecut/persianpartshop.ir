/// <reference lib="webworker" />

import { cacheNames, setCacheNameDetails } from 'workbox-core'
import { CacheExpiration, ExpirationPlugin } from 'workbox-expiration'
import { createHandlerBoundToURL, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { StaleWhileRevalidate } from 'workbox-strategies'
import { offlineImageCache, offlineMaxAge, offlineMediaKey, publicImageUrl, readOfflineMedia, sharedOfflineImageCache } from '@/modules/pwa/offline-storage'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0] }
declare const __PWA_RELEASE__: string
declare const __PWA_CDN_ORIGIN__: string

const cachePrefix = 'persianpart'
const imageCachePrefix = `${cachePrefix}-catalog-images-`
const imageCache = imageCachePrefix + __PWA_RELEASE__
const imageExpiration = { maxEntries: 100, maxAgeSeconds: 7 * 24 * 60 * 60 }

// Installation fills a fresh precache while the old worker still serves its own.
setCacheNameDetails({ prefix: cachePrefix, suffix: __PWA_RELEASE__ })
const manifest = self.__WB_MANIFEST
const savedClients = new Set<string>()
precacheAndRoute(manifest)
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
  allowlist: [/^\/(?=\?|$)|^\/(?:product|cart|orders|plans|account|login)(?=[/?]|$)/],
  denylist: [/^[^?]*\.[a-z0-9]+(?=\?|$)/i, /^\/api(?=[/?]|$)/],
}))

const runtimeImages = new StaleWhileRevalidate({
  cacheName: imageCache,
  fetchOptions: { cache: 'reload' },
  plugins: [
    { cacheWillUpdate: async ({ response }) => response.status === 200 ? response : null },
    new ExpirationPlugin(imageExpiration),
  ],
})
registerRoute(
  ({ url, request, sameOrigin }) => request.destination === 'image' &&
    ((sameOrigin && url.pathname.startsWith('/assets/images/')) || !!publicImageUrl(url.href, self.location.origin, __PWA_CDN_ORIGIN__)),
  async ({ event, request, url }) => {
    try {
      const clientId = 'clientId' in event ? event.clientId : ''
      const saved = typeof clientId === 'string' && savedClients.has(clientId)
      const pack = await readOfflineMedia()
      const hash = pack?.imageKeys?.[url.href] ?? pack?.imageKeys?.[url.pathname]
      if (pack?.completedAt && Date.now() < Math.min(pack.accessUntil, pack.completedAt + offlineMaxAge) &&
          Object.hasOwn(pack.imageSizes, url.href)) {
        if (hash && saved) {
          const cached = await caches.match(offlineMediaKey(self.location.origin, hash), { cacheName: sharedOfflineImageCache })
          if (cached) return cached
          if (typeof clientId === 'string' && clientId) {
            const client = await self.clients.get(clientId)
            client?.postMessage({ type: 'OFFLINE_MEDIA_MISSING' })
          }
          return await matchPrecache('/assets/images/placeholder.svg') ?? Response.error()
        }
        const cached = await caches.match(url.href, { cacheName: offlineImageCache(pack.id) })
        if (cached) {
          if (saved || !self.navigator.onLine) return cached
          const fresh = await fetch(request).catch(() => undefined)
          return fresh?.ok || fresh?.type === 'opaque' ? fresh : cached
        }
      }
    } catch { /* Fall back to the normal image request. */ }
    if (url.origin === self.location.origin && url.pathname.startsWith('/assets/images/')) {
      return runtimeImages.handle({ event, request })
    }
    return fetch(request)
  },
)

self.addEventListener('message', (event) => {
  if (event.data?.type === 'OFFLINE_READ_SOURCE' && event.source && 'id' in event.source) {
    const id = event.source.id
    if (event.data.saved === true) savedClients.add(id)
    else savedClients.delete(id)
    event.ports[0]?.postMessage(true)
  }
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting())
  if (event.data?.type === 'VERIFY_OFFLINE_SHELL' && event.ports[0]) {
    event.waitUntil((async () => {
      const urls = manifest.map(entry => typeof entry === 'string' ? entry : entry.url)
      const requiredChunks = [
        /\/zxing_reader-.*\.wasm$/,
        /\/product-qr-camera-.*\.js$/,
        /\/_product-image-viewer-.*\.js$/,
        /\/_product-image-viewer-.*\.css$/,
      ]
      const hasRequiredChunks = requiredChunks.every(pattern => urls.some(url => pattern.test(url)))
      for (const url of urls) {
        if (!await matchPrecache(url)) {
          event.ports[0]?.postMessage(false)
          return
        }
      }
      event.ports[0]?.postMessage(hasRequiredChunks && !!await matchPrecache('/index.html'))
    })().catch(() => event.ports[0]?.postMessage(false)))
  }
})

self.addEventListener('activate', (event) => {
  event.waitUntil(purgeOldCaches())
})

// The previous PWA on this origin kept a default-named Workbox precache.
const isLegacyPrecache = (name: string) => name.startsWith('workbox-precache-')

// Replacing the previous PWA must not wait for every old tab to close, or users keep
// running it from its cache. Later updates of this app still wait for the user's prompt.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.keys().then(names => names.some(isLegacyPrecache) ? self.skipWaiting() : undefined))
})

async function purgeOldCaches() {
  const names = await caches.keys()
  const replacesLegacyApp = names.some(isLegacyPrecache)
  await Promise.all(names.map(async (name) => {
    if (name === cacheNames.precache || name === imageCache) return

    const isImageCache = name.startsWith(imageCachePrefix) || name === 'catalog-images-v1'
    if (isImageCache) {
      await new CacheExpiration(name, imageExpiration).delete()
    }
    if (isImageCache || name.startsWith(`${cachePrefix}-precache-`) || isLegacyPrecache(name)) {
      await caches.delete(name)
    }
  }))
  await self.clients.claim()
  if (replacesLegacyApp) {
    // Open tabs still run the previous app; load this one in their place.
    const windows = await self.clients.matchAll({ type: 'window' })
    await Promise.all(windows.map(client => client.navigate(client.url).catch(() => null)))
  }
}
