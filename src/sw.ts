/// <reference lib="webworker" />

declare const files: Record<string, string>
declare const version: string
const worker = self as unknown as ServiceWorkerGlobalScope
const prefix = 'limber-'
const cacheName = prefix + version

worker.addEventListener('install', (event) => {
  // A failed download or mixed release must leave the active cache intact.
  const requests = Object.keys(files).map(
    (url) => new Request(url, { cache: 'reload', integrity: files[url] }),
  )
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)))
})

// Wait for pages using the old bundle to close before retiring it.
worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(prefix) && name !== cacheName)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => worker.clients.claim()),
  )
})

worker.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (url.origin !== worker.location.origin || !files[path]) return
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(path))
      .then((hit) => hit || fetch(request)),
  )
})

export {}
