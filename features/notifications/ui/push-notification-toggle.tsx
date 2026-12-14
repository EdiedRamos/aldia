'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { cn } from 'cn'
import {
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  Loader2Icon,
  SendIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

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

export interface PushNotificationToggleProps {
  className?: string
  vapidPublicKey?: string
  isDemo?: boolean
}

export function PushNotificationToggle({
  className,
  vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  isDemo = false,
}: PushNotificationToggleProps) {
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

  if (!mounted) {
    return null
  }

  if (isDemo) {
    return (
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3',
          className
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <BellOffIcon className="size-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-medium leading-none">
              Alertas push de servicios
            </p>
            <p className="text-xs text-muted-foreground">
              Disponible en cuentas autorizadas para recibir recordatorios en tu
              dispositivo.
            </p>
          </div>
        </div>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger
              render={
                <span
                  tabIndex={0}
                  className="inline-flex cursor-not-allowed"
                  aria-label="Disponible en cuentas autorizadas"
                />
              }
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled
                className="pointer-events-none"
              >
                <BellIcon aria-hidden="true" />
                <span>Activar alertas</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Disponible en cuentas autorizadas</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    )
  }

  if (needsIOSStandalone) {
    return (
      <div
        role="status"
        className={cn(
          'flex items-start gap-3 rounded-xl border bg-muted/40 px-4 py-3 text-sm',
          className
        )}
      >
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <SmartphoneIcon className="size-4" aria-hidden="true" />
        </div>
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">
            Activa las alertas desde tu pantalla de inicio
          </p>
          <p className="text-xs text-muted-foreground">
            En iOS debes abrir <span className="font-medium">aldia</span> desde
            el ícono de tu pantalla de inicio (Compartir → Agregar a inicio)
            para activar las notificaciones push.
          </p>
        </div>
      </div>
    )
  }

  if (!isSupported) {
    return (
      <div
        role="status"
        className={cn(
          'flex items-center gap-3 rounded-xl border bg-muted/30 px-4 py-3 text-xs text-muted-foreground',
          className
        )}
      >
        <BellOffIcon className="size-4 shrink-0" aria-hidden="true" />
        <span>
          Este navegador no es compatible con notificaciones push nativas.
        </span>
      </div>
    )
  }

  const currentPermission = permissionOverride ?? Notification.permission

  async function handleEnable() {
    const publicKey = vapidPublicKey?.trim()
    if (!publicKey) {
      toast.error(
        'Falta configurar la clave pública VAPID para activar notificaciones.'
      )
      return
    }

    setIsMutating(true)
    try {
      const permission = await Notification.requestPermission()
      setPermissionOverride(permission)

      if (permission !== 'granted') {
        toast.info(
          permission === 'denied'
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

  async function handleDisable() {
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

  async function handleSendTest() {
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

  const isSubscribed = Boolean(subscription)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            isSubscribed
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : currentPermission === 'denied'
                ? 'bg-destructive/10 text-destructive'
                : 'bg-muted text-muted-foreground'
          )}
        >
          {isSubscribed ? (
            <BellRingIcon className="size-4" aria-hidden="true" />
          ) : currentPermission === 'denied' ? (
            <BellOffIcon className="size-4" aria-hidden="true" />
          ) : (
            <BellIcon className="size-4" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-medium leading-none">
            {isSubscribed
              ? 'Alertas push activas'
              : currentPermission === 'denied'
                ? 'Alertas bloqueadas'
                : 'Alertas push de servicios'}
          </p>
          <p className="text-xs text-muted-foreground">
            {isSubscribed
              ? 'Recibirás recordatorios de pagos directamente en este dispositivo.'
              : currentPermission === 'denied'
                ? 'Habilita los permisos de notificación en la configuración de tu navegador.'
                : 'Activa notificaciones nativas para recordar tus fechas de pago.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isSubscribed ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSendTest}
              disabled={isSendingTest || isMutating}
            >
              {isSendingTest ? (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              ) : (
                <SendIcon aria-hidden="true" />
              )}
              <span>Probar alerta</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDisable}
              disabled={isMutating || isSendingTest}
            >
              {isMutating && (
                <Loader2Icon className="animate-spin" aria-hidden="true" />
              )}
              <span>Desactivar</span>
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleEnable}
            disabled={
              isChecking || isMutating || currentPermission === 'denied'
            }
          >
            {isMutating ? (
              <Loader2Icon className="animate-spin" aria-hidden="true" />
            ) : (
              <BellIcon aria-hidden="true" />
            )}
            <span>Activar alertas</span>
          </Button>
        )}
      </div>
    </div>
  )
}
