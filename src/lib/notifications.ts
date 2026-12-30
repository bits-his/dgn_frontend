import { api } from '@/lib/api'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.permission
}

export async function showBrowserNotification({
  title,
  body,
  url = '/alerts',
  tag,
}: {
  title: string
  body: string
  url?: string
  tag?: string
}) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/favicon-32x32.png',
          tag: tag || `fm-${Date.now()}`,
          data: { url },
        })
        return
      }
    }
    const n = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    })
    n.onclick = () => {
      window.focus()
      window.location.href = url
      n.close()
    }
  } catch {
    // Ignore browser notification errors silently.
  }
}

export async function enableNotifications(): Promise<{
  permission: NotificationPermission | 'unsupported'
  pushSubscribed: boolean
}> {
  if (!notificationsSupported()) {
    return { permission: 'unsupported', pushSubscribed: false }
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return { permission, pushSubscribed: false }
  }

  let pushSubscribed = false
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready
      const { data } = await api.get('/notifications/vapid-key')
      if (data?.publicKey) {
        const existing = await reg.pushManager.getSubscription()
        const subscription =
          existing ||
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(data.publicKey),
          }))
        await api.post('/notifications/subscribe', {
          subscription: subscription.toJSON(),
        })
        pushSubscribed = true
      }
    } catch {
      // Level A browser notifications still work even if Web Push registration fails.
    }
  }

  return { permission, pushSubscribed }
}

export async function isPushSubscribed(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) return false
    const sub = await reg.pushManager.getSubscription()
    return Boolean(sub)
  } catch {
    return false
  }
}

export async function disablePushNotifications(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await api.post('/notifications/unsubscribe', { endpoint: sub.endpoint }).catch((err) => { console.warn("[notifications]", err?.message || err) })
      await sub.unsubscribe()
    }
  } catch {
    // Ignore errors.
  }
}
