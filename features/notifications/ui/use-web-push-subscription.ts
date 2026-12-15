'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'

const emptySubscribe = () => () => {}

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

export function urlBase64ToUint8Array(
  base64String: string
): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')

  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }

  return outputArray
}

function detectIsIOS(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }
  const userAgent = navigator.userAgent || ''
  const isClassicIOS =
    /iPad|iPhone|iPod/.test(userAgent) &&
    !(window as Window & { MSStream?: unknown }).MSStream
  const isModernIPadOS =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1

  return isClassicIOS || isModernIPadOS
}

function detectIsStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  const matchesMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  const navigatorStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  )

  return matchesMedia || navigatorStandalone
}

function detectPushSupport(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export type WebPushDeviceStatus =
  | 'loading'
  | 'demo'
  | 'ios-needs-install'
  | 'unsupported'
  | 'blocked'
  | 'active'
  | 'inactive'

export interface UseWebPushSubscriptionOptions {
  vapidPublicKey?: string
  isDemo?: boolean
}

export interface UseWebPushSubscriptionResult {
  mounted: boolean
  isDemo: boolean
  isIOS: boolean
  isStandalone: boolean
  needsIOSStandalone: boolean
  isSupported: boolean
  permission: NotificationPermission | null
  isSubscribed: boolean
  isChecking: boolean
  isMutating: boolean
  isSendingTest: boolean
  status: WebPushDeviceStatus
  enable: () => Promise<void>
  disable: () => Promise<void>
  sendTest: () => Promise<void>
}

export function useWebPushSubscription({
  vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  isDemo = false,
}: UseWebPushSubscriptionOptions = {}): UseWebPushSubscriptionResult {
  const mounted = useIsMounted()
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null
  )
  const [isChecking, setIsChecking] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [isSendingTest, setIsSendingTest] = useState(false)
  const [permissionOverride, setPermissionOverride] =
    useState<NotificationPermission | null>(null)

  const isIOS = mounted ? detectIsIOS() : false
  const isStandalone = mounted ? detectIsStandalone() : false
  const isSupported = mounted ? detectPushSupport() : false
  const needsIOSStandalone = mounted && isIOS && !isStandalone

  useEffect(() => {
    if (!mounted || isDemo || !isSupported || needsIOSStandalone) {
      return
    }

    let cancelled = false

    async function loadExistingSubscription() {
      try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        const existing = registration
          ? await registration.pushManager.getSubscription()
          : null

        if (!cancelled) {
          setSubscription(existing)
        }
      } catch {
        if (!cancelled) {
          setSubscription(null)
        }
      } finally {
        if (!cancelled) {
          setIsChecking(false)
        }
      }
    }

    void loadExistingSubscription()

    return () => {
      cancelled = true
    }
  }, [mounted, isDemo, isSupported, needsIOSStandalone])

  const permission: NotificationPermission | null =
    mounted && isSupported
      ? (permissionOverride ?? Notification.permission)
      : null

  const isSubscribed = Boolean(subscription)

  const status: WebPushDeviceStatus = !mounted
    ? 'loading'
    : isDemo
      ? 'demo'
      : needsIOSStandalone
        ? 'ios-needs-install'
        : !isSupported
          ? 'unsupported'
          : isSubscribed
            ? 'active'
            : permission === 'denied'
              ? 'blocked'
              : isChecking
                ? 'loading'
                : 'inactive'

  async function enable() {
    if (isDemo || !isSupported || needsIOSStandalone) {
      return
    }

    const publicKey = vapidPublicKey?.trim()
    if (!publicKey) {
      toast.error(
        'Falta configurar la clave pública VAPID para activar notificaciones.'
      )
      return
    }

    setIsMutating(true)
    try {
      const requestedPermission = await Notification.requestPermission()
      setPermissionOverride(requestedPermission)

      if (requestedPermission !== 'granted') {
        toast.info(
          requestedPermission === 'denied'
            ? 'Permiso de notificaciones denegado. Puedes habilitarlo desde los ajustes del navegador.'
            : 'No se otorgó permiso para mostrar notificaciones.'
        )
        return
      }

      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      })
      const readyRegistration =
        (await navigator.serviceWorker.ready) ?? registration

      const existing = await readyRegistration.pushManager.getSubscription()
      const activeSub =
        existing ??
        (await readyRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }))

      const serialized = activeSub.toJSON()
      const p256dh = serialized.keys?.p256dh
      const auth = serialized.keys?.auth

      if (!serialized.endpoint || !p256dh || !auth) {
        if (!existing) {
          await activeSub.unsubscribe().catch(() => {})
        }
        throw new Error('La suscripción generada por el navegador es inválida.')
      }

      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          endpoint: serialized.endpoint,
          keys: { p256dh, auth },
        }),
      })

      if (!response.ok) {
        if (!existing) {
          await activeSub.unsubscribe().catch(() => {})
        }
        const errorData = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(
          errorData?.error ?? 'No se pudo activar las notificaciones.'
        )
      }

      setSubscription(activeSub)
      toast.success('Notificaciones push activadas en este dispositivo.')
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo activar las notificaciones.'
      )
    } finally {
      setIsMutating(false)
    }
  }

  async function disable() {
    if (!subscription) {
      return
    }

    setIsMutating(true)
    try {
      const endpoint = subscription.endpoint
      const response = await fetch('/api/push/subscribe', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      })

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(
          errorData?.error ?? 'No se pudo desactivar las notificaciones.'
        )
      }

      await subscription.unsubscribe()
      setSubscription(null)
      toast.success('Notificaciones push desactivadas en este dispositivo.')
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo desactivar las notificaciones.'
      )
    } finally {
      setIsMutating(false)
    }
  }

  async function sendTest() {
    if (!subscription) {
      return
    }

    setIsSendingTest(true)
    try {
      const response = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      })

      if (response.status === 410) {
        await subscription.unsubscribe().catch(() => {})
        setSubscription(null)
        toast.error(
          'Tu suscripción expiró. Vuelve a activar las alertas en este dispositivo.'
        )
        return
      }

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        throw new Error(
          errorData?.error ?? 'No se pudo enviar la alerta de prueba.'
        )
      }

      toast.success('Alerta de prueba enviada a este dispositivo.')
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo enviar la alerta de prueba.'
      )
    } finally {
      setIsSendingTest(false)
    }
  }

  return {
    mounted,
    isDemo,
    isIOS,
    isStandalone,
    needsIOSStandalone,
    isSupported,
    permission,
    isSubscribed,
    isChecking,
    isMutating,
    isSendingTest,
    status,
    enable,
    disable,
    sendTest,
  }
}
