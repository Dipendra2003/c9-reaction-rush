import { ACTIVATION_RESPONSE_MESSAGE, handleActivationMessage, handleCacheVersionRequest } from '../protocol'
import { canActivateSafely } from './safety'

// The build injects this manifest into the worker before it runs.
declare const self: ServiceWorkerGlobalScope & {
  precache: { version: string; paths: string[] }
}

const scope = self.registration.scope
const prefix = 'reaction-rush:' + scope + ':'
const current = prefix + self.precache.version
const urls = new Set(self.precache.paths.map((path) => new URL(path, scope).href))
const index = new URL('index.html', scope).href

self.addEventListener('install', (event) => {
  const requests = [...urls].map((url) => new Request(url, { cache: 'reload' }))
  event.waitUntil(caches.open(current).then((cache) => cache.addAll(requests)))
})

self.addEventListener('message', (event) => {
  if (handleCacheVersionRequest(event.data, self.precache.version, (response) => event.ports[0]?.postMessage(response))) return
  handleActivationMessage(
    event.data,
    (activation) => event.waitUntil(activation),
    () => self.skipWaiting(),
    async () => {
      try {
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        return await canActivateSafely(clients)
      } catch {
        return 'communication-failure'
      }
    },
    (response) => event.ports[0]?.postMessage({ type: ACTIVATION_RESPONSE_MESSAGE, ...response }),
  )
})

// Leave updates waiting while older tabs use their matching cache.
async function activate() {
  const names = await caches.keys()
  const outdated = names.filter((name) => name.startsWith(prefix) && name !== current)
  await Promise.all(outdated.map((name) => caches.delete(name)))
  await self.clients.claim()
}

self.addEventListener('activate', (event) => {
  event.waitUntil(activate())
})

async function serve(key: string, request: Request): Promise<Response> {
  const cached = await caches.match(key, { cacheName: current }).catch(() => undefined)
  return cached ?? fetch(request)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  url.hash = ''
  if (request.mode === 'navigate') url.search = ''
  const key = url.href === scope ? index : url.href
  if (urls.has(key)) event.respondWith(serve(key, request))
})

export {}
