const SHELL_CACHE = "aureo-shell-v1"
const OFFLINE_URL = "/offline.html"

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.add(OFFLINE_URL)).then(() => {
      return self.skipWaiting()
    })
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener("fetch", (event) => {
  const { request } = event

  if (request.method !== "GET") return
  if (new URL(request.url).origin !== self.location.origin) return

  if (request.mode !== "navigate") return

  event.respondWith(
    fetch(request).catch(() => caches.match(OFFLINE_URL))
  )
})
