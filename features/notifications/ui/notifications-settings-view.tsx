'use client'

import Link from 'next/link'
import { cn } from 'cn'
import {
  ArrowRightIcon,
  BanknoteIcon,
  BellIcon,
  BellOffIcon,
  BellRingIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  ReceiptTextIcon,
  SendIcon,
  ShieldAlertIcon,
  SmartphoneIcon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  useWebPushSubscription,
  type WebPushDeviceStatus,
} from '@/features/notifications/ui/use-web-push-subscription'

const SERVICE_REMINDER_MILESTONES = [
  {
    id: 'DAYS_BEFORE_3',
    label: '3 días antes del vencimiento',
    detail: 'Anticipa tu flujo de caja antes de la fecha de corte.',
  },
  {
    id: 'DAYS_BEFORE_1',
    label: '1 día antes del vencimiento',
    detail: 'Recordatorio preventivo para evitar recargos por mora.',
  },
  {
    id: 'DUE_TODAY',
    label: 'El mismo día del vencimiento',
    detail: 'Aviso prioritario si el periodo aún no tiene pago registrado.',
  },
  {
    id: 'OVERDUE_1',
    label: '1 día después si sigue pendiente',
    detail: 'Último recordatorio de seguimiento cuando el pago quedó vencido.',
  },
] as const

function DeviceStatusBadge({ status }: { status: WebPushDeviceStatus }) {
  switch (status) {
    case 'active':
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2Icon aria-hidden="true" />
          Activadas en este dispositivo
        </Badge>
      )
    case 'blocked':
      return (
        <Badge variant="destructive">
          <BellOffIcon aria-hidden="true" />
          Bloqueadas en ajustes del navegador
        </Badge>
      )
    case 'demo':
      return (
        <Badge
          variant="outline"
          className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
        >
          <ShieldAlertIcon aria-hidden="true" />
          Disponible en cuentas autorizadas
        </Badge>
      )
    case 'ios-needs-install':
      return (
        <Badge variant="secondary">
          <SmartphoneIcon aria-hidden="true" />
          Requiere pantalla de inicio
        </Badge>
      )
    case 'unsupported':
      return (
        <Badge variant="secondary">
          <BellOffIcon aria-hidden="true" />
          No compatible
        </Badge>
      )
    case 'loading':
      return (
        <Badge variant="secondary">
          <Loader2Icon className="animate-spin" aria-hidden="true" />
          Verificando
        </Badge>
      )
    case 'inactive':
      return (
        <Badge variant="secondary">
          <BellIcon aria-hidden="true" />
          Desactivadas
        </Badge>
      )
  }
}

export interface NotificationsSettingsViewProps {
  vapidPublicKey?: string
  isDemo?: boolean
}

export function NotificationsSettingsView({
  vapidPublicKey,
  isDemo = false,
}: NotificationsSettingsViewProps) {
  const {
    mounted,
    isSubscribed,
    isChecking,
    isMutating,
    isSendingTest,
    status,
    enable,
    disable,
    sendTest,
  } = useWebPushSubscription({ vapidPublicKey, isDemo })

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 lg:p-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight md:text-lg">
          Centro de notificaciones
        </h2>
        <p className="text-base text-muted-foreground md:text-sm">
          Configura las alertas push nativas en este dispositivo y revisa los
          recordatorios automáticos activos en tu cuenta.
        </p>
      </div>

      {/* Block 1: Current Device (Web Push) */}
      <Card>
        <CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 border-b sm:grid-cols-[auto_1fr_auto] sm:items-start">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-lg',
              status === 'active'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : status === 'blocked'
                  ? 'bg-destructive/10 text-destructive'
                  : status === 'demo'
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'bg-muted text-muted-foreground'
            )}
          >
            {status === 'active' ? (
              <BellRingIcon className="size-5" aria-hidden="true" />
            ) : status === 'blocked' ||
              status === 'unsupported' ||
              status === 'demo' ? (
              <BellOffIcon className="size-5" aria-hidden="true" />
            ) : status === 'ios-needs-install' ? (
              <SmartphoneIcon className="size-5" aria-hidden="true" />
            ) : (
              <BellIcon className="size-5" aria-hidden="true" />
            )}
          </div>
          <div className="col-span-2 row-start-2 min-w-0 space-y-1 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <CardTitle>Este dispositivo (Web Push)</CardTitle>
            <CardDescription>
              Recibe avisos nativos directamente en tu teléfono o computador sin
              depender de servicios pagos.
            </CardDescription>
          </div>
          <div className="col-start-2 row-start-1 min-w-0 justify-self-end sm:col-start-3 sm:row-start-1">
            <DeviceStatusBadge status={status} />
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!mounted ? (
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-8 w-40" />
            </div>
          ) : status === 'demo' ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="status"
                className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-4 text-sm text-amber-950 md:px-3.5 md:py-2.5 md:text-xs dark:border-amber-400/20 dark:text-amber-200"
              >
                <p className="font-medium">Disponible en cuentas autorizadas</p>
                <p className="mt-0.5 text-amber-900/80 dark:text-amber-200/80">
                  Las notificaciones push en tiempo real están deshabilitadas en
                  el Modo Demo para evitar suscripciones temporales.
                </p>
              </div>

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <span
                        tabIndex={0}
                        className="inline-flex shrink-0 cursor-not-allowed"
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
                      <span>Activar notificaciones</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Disponible en cuentas autorizadas
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          ) : status === 'ios-needs-install' ? (
            <div
              role="status"
              className="flex flex-col items-start gap-2.5 rounded-lg border bg-muted/40 p-4 text-sm sm:flex-row sm:gap-3 md:p-3.5"
            >
              <SmartphoneIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-medium text-foreground">
                  Activa las alertas desde tu pantalla de inicio
                </p>
                <p className="text-sm text-muted-foreground md:text-xs">
                  En iOS Safari debes instalar{' '}
                  <span className="font-medium text-foreground">aldia</span>{' '}
                  como app web (Compartir → Agregar a inicio) y abrirla desde
                  ese ícono para habilitar las notificaciones push.
                </p>
              </div>
            </div>
          ) : status === 'unsupported' ? (
            <div
              role="status"
              className="flex flex-col items-start gap-2.5 rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-3 md:p-3.5 md:text-xs"
            >
              <BellOffIcon className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Este navegador no es compatible con notificaciones push nativas.
                Prueba desde Chrome, Edge, Firefox o Safari (PWA en iOS 16.4+).
              </span>
            </div>
          ) : status === 'blocked' ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="status"
                className="space-y-1 rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-sm md:p-3.5 md:text-xs"
              >
                <p className="font-medium text-destructive">
                  El navegador bloqueó el permiso de notificaciones
                </p>
                <p className="text-muted-foreground">
                  Abre los ajustes de permisos de este sitio en tu navegador,
                  permite las notificaciones para aldia y vuelve a intentarlo.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled
                className="shrink-0"
              >
                <BellOffIcon aria-hidden="true" />
                <span>Activar notificaciones</span>
              </Button>
            </div>
          ) : isSubscribed ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Este dispositivo está suscrito y listo para recibir
                recordatorios automáticos de pagos pendientes.
              </p>
              <div className="flex flex-wrap items-center gap-2">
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
                  <span>Enviar notificación de prueba</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={disable}
                  disabled={isMutating || isSendingTest}
                >
                  {isMutating ? (
                    <Loader2Icon className="animate-spin" aria-hidden="true" />
                  ) : (
                    <BellOffIcon aria-hidden="true" />
                  )}
                  <span>Desactivar notificaciones</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Las alertas aún están pendientes de activar en este dispositivo.
                Actívalas para recibir recordatorios antes de cada vencimiento.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={enable}
                disabled={isChecking || isMutating}
                className="shrink-0"
              >
                {isMutating || isChecking ? (
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                ) : (
                  <BellIcon aria-hidden="true" />
                )}
                <span>Activar notificaciones</span>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Block 2: Scheduled Alerts (Recurring Services) */}
      <Card>
        <CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 border-b sm:grid-cols-[auto_1fr_auto] sm:items-start">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ReceiptTextIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="col-span-2 row-start-2 min-w-0 space-y-1 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <CardTitle>Servicios recurrentes</CardTitle>
            <CardDescription>
              Recordatorios automáticos para servicios públicos, internet,
              arriendos y suscripciones activas sin comprobante registrado.
            </CardDescription>
          </div>
          <div className="col-start-2 row-start-1 shrink-0 justify-self-end sm:col-start-3 sm:row-start-1">
            <Badge variant={isSubscribed ? 'default' : 'secondary'}>
              {isSubscribed ? 'Activas' : 'Evaluación diaria'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col items-start justify-between gap-3 rounded-lg border bg-muted/35 p-4 text-sm sm:flex-row sm:items-center md:px-3.5 md:py-2.5">
            <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-2.5">
              <ClockIcon
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium">
                  Evaluación diaria a las 8:00 AM (hora Colombia)
                </p>
                <p className="text-sm text-muted-foreground md:text-xs">
                  Zona horaria America/Bogota · Solo se envían alertas para
                  servicios activos cuyo periodo actual siga pendiente.
                </p>
              </div>
            </div>
            <Link
              href="/servicios"
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              <span>Ver servicios</span>
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </div>

          <Separator />

          <div className="space-y-3 md:space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <CalendarClockIcon className="size-3.5" aria-hidden="true" />
              <span>Ventanas de aviso programadas</span>
            </div>
            <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:gap-2.5">
              {SERVICE_REMINDER_MILESTONES.map((milestone) => (
                <li
                  key={milestone.id}
                  className="rounded-lg border bg-background/60 p-4 sm:p-5 md:p-3"
                >
                  <p className="text-base font-medium md:text-sm">
                    {milestone.label}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground md:mt-0.5 md:text-xs">
                    {milestone.detail}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Block 3: Future Scalability (Loans) */}
      <Card className="border-dashed bg-muted/20">
        <CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3 sm:grid-cols-[auto_1fr_auto] sm:items-start">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <BanknoteIcon className="size-5" aria-hidden="true" />
          </div>
          <div className="col-span-2 row-start-2 min-w-0 space-y-1 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <CardTitle className="text-muted-foreground">
              Recordatorios de cuotas de préstamos
            </CardTitle>
            <CardDescription>
              Alertas automáticas para vencimientos de cuotas programadas y
              cortes mensuales de intereses en préstamos activos.
            </CardDescription>
          </div>
          <div className="col-start-2 row-start-1 shrink-0 justify-self-end sm:col-start-3 sm:row-start-1">
            <Badge variant="secondary">Próximamente</Badge>
          </div>
        </CardHeader>
      </Card>
    </div>
  )
}
