const DEFAULT_NOTIFICATION_URL = '/servicios'
const DEFAULT_ICON_PATH = '/icons/icon-192x192.png'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

function resolveSafeUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return DEFAULT_NOTIFICATION_URL
  }

  try {
    const resolved = new URL(rawUrl, self.location.origin)
    if (resolved.origin !== self.location.origin) {
      return DEFAULT_NOTIFICATION_URL
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`
  } catch {
    return DEFAULT_NOTIFICATION_URL
  }
}

function parsePushPayload(event) {
  if (!event.data) {
    return {}
  }

  try {
    const parsed = event.data.json()
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    const fallbackText = event.data.text()
    return fallbackText ? { body: fallbackText } : {}
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event)
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : 'aldia'
  const body = typeof payload.body === 'string' ? payload.body : ''
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim()
      : 'aldia-notification'
  const url = resolveSafeUrl(payload.url)

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: DEFAULT_ICON_PATH,
      badge: DEFAULT_ICON_PATH,
      tag,
      data: { url },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = resolveSafeUrl(event.notification?.data?.url)
  const absoluteTargetUrl = new URL(targetUrl, self.location.origin).href

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin)) {
            if (client.url !== absoluteTargetUrl && 'navigate' in client) {
              return client.navigate(targetUrl).then((navigated) => {
                return (navigated || client).focus()
              })
            }
            return client.focus()
          }
        }

        return self.clients.openWindow(targetUrl)
      })
  )
})
