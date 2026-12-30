/// <reference lib="webworker" />

declare const files: Record<string, string>
declare const version: string
const worker = self as unknown as ServiceWorkerGlobalScope
const prefix = 'limber-'
const cacheName = prefix + version

// Chromium 53 crashes the page when a worker's request carries `integrity`, so the hash is checked here.
function store(cache: Cache, url: string) {
  return fetch(url, { cache: 'reload' }).then((response) =>
    response
      .clone()
      .arrayBuffer()
      .then((body) => crypto.subtle.digest('SHA-256', body))
      .then((digest) => {
        const hash = btoa(String.fromCharCode(...new Uint8Array(digest)))
        if (!response.ok || hash !== files[url]) throw new Error(`Mixed release: ${url}`)
        return cache.put(url, response)
      }),
  )
}

// A failed download or mixed release rejects the install, which leaves the active worker and its cache in place.
worker.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        Promise.all(
          Object.keys(files).map((url) =>
            store(cache, url).then(
              () => null,
              (error: unknown) => error,
            ),
          ),
        ),
      )
      .then((failures) => {
        const failure = failures.find(Boolean)
        if (!failure) return
        return caches.delete(cacheName).then(() => Promise.reject(failure))
      }),
  )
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
