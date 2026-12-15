'use client'

import { cn } from 'cn'
import {
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  Loader2Icon,
  SendIcon,
  SmartphoneIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  urlBase64ToUint8Array,
  useWebPushSubscription,
} from '@/features/notifications/ui/use-web-push-subscription'

export { urlBase64ToUint8Array }

export interface PushNotificationToggleProps {
  className?: string
  vapidPublicKey?: string
  isDemo?: boolean
}

export function PushNotificationToggle({
  className,
  vapidPublicKey,
  isDemo = false,
}: PushNotificationToggleProps) {
  const {
    mounted,
    needsIOSStandalone,
    isSupported,
    permission,
    isSubscribed,
    isChecking,
    isMutating,
    isSendingTest,
    enable,
    disable,
    sendTest,
  } = useWebPushSubscription({ vapidPublicKey, isDemo })

  if (!mounted) {
    return null
  }

  if (isDemo) {
    return (
      <div
        className={cn(
          'flex flex-col items-start justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:px-4 sm:py-3',
          className
        )}
      >
        <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <BellOffIcon className="size-4" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm leading-none font-medium">
              Alertas push de servicios
            </p>
            <p className="text-sm text-muted-foreground md:text-xs">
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
          'flex flex-col items-start gap-2.5 rounded-xl border bg-muted/40 p-4 text-sm sm:flex-row sm:gap-3 sm:px-4 sm:py-3',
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
          <p className="text-sm text-muted-foreground md:text-xs">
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

  return (
    <div
      className={cn(
        'flex flex-col items-start justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:px-4 sm:py-3',
        className
      )}
    >
      <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-3">
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            isSubscribed
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : permission === 'denied'
                ? 'bg-destructive/10 text-destructive'
                : 'bg-muted text-muted-foreground'
          )}
        >
          {isSubscribed ? (
            <BellRingIcon className="size-4" aria-hidden="true" />
          ) : permission === 'denied' ? (
            <BellOffIcon className="size-4" aria-hidden="true" />
          ) : (
            <BellIcon className="size-4" aria-hidden="true" />
          )}
        </div>
        <div className="space-y-0.5">
          <p className="text-sm leading-none font-medium">
            {isSubscribed
              ? 'Alertas push activas'
              : permission === 'denied'
                ? 'Alertas bloqueadas'
                : 'Alertas push de servicios'}
          </p>
          <p className="text-sm text-muted-foreground md:text-xs">
            {isSubscribed
              ? 'Recibirás recordatorios de pagos directamente en este dispositivo.'
              : permission === 'denied'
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
              onClick={sendTest}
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
              onClick={disable}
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
            onClick={enable}
            disabled={isChecking || isMutating || permission === 'denied'}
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
