'use client'

import {
  AlertCircleIcon,
  BellRingIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  Loader2Icon,
  Share2Icon,
  SparklesIcon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuthActions } from '@/features/auth/ui/use-auth-actions'

const PREVIEW_RADAR_ITEMS = [
  {
    title: 'Arriendo Apt. 402',
    meta: 'Servicio · Mañana',
    amount: '$ 1.350.000',
    tone: 'warning',
  },
  {
    title: 'Camilo Pardo — Cuota #3',
    meta: 'Préstamo · En 3 días',
    amount: '$ 420.000',
    tone: 'primary',
  },
  {
    title: 'Internet Fibra 600 Mb',
    meta: 'Servicio · En 5 días',
    amount: '$ 89.900',
    tone: 'neutral',
  },
] as const

export function LandingHero() {
  const { loadingMode, isLoading, error, handleGoogleSignIn, handleStartDemo } =
    useAuthActions('/dashboard')

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden pt-12 pb-16 sm:pt-20 sm:pb-24"
    >
      {/* Subtle architectural emerald atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 -z-10 mx-auto h-80 max-w-4xl rounded-full bg-primary/12 blur-3xl dark:bg-primary/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_15%,#000_55%,transparent_100%)] [background-size:24px_24px] opacity-60 dark:opacity-35"
      />

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <Badge
            variant="outline"
            className="mb-5 h-auto max-w-full gap-2 border-primary/25 bg-primary/8 px-3 py-1 text-center text-xs font-medium whitespace-normal text-primary dark:border-primary/35 dark:bg-primary/15"
          >
            <span
              className="size-1.5 shrink-0 rounded-full bg-primary"
              aria-hidden="true"
            />
            <span>PWA · Finanzas personales · Open Source</span>
          </Badge>

          <h1
            id="hero-heading"
            className="text-3xl leading-[1.12] font-bold tracking-tight text-balance text-foreground sm:text-5xl lg:text-[3.35rem]"
          >
            Tus préstamos, intereses y servicios siempre{' '}
            <span className="text-primary">al día</span>.
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground sm:mt-5 sm:text-lg">
            <strong>aldia</strong> es una Progressive Web App para controlar
            capital vivo, calcular cuotas o intereses rotativos, organizar
            servicios recurrentes y automatizar recordatorios sin hojas de
            cálculo.
          </p>

          <div className="mt-8 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Button
              type="button"
              size="lg"
              onClick={handleStartDemo}
              disabled={isLoading}
              className="min-h-12 w-full px-6 text-sm font-semibold shadow-sm sm:h-11 sm:min-h-0 sm:w-auto"
            >
              {loadingMode === 'demo' ? (
                <Loader2Icon
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <SparklesIcon className="size-4" aria-hidden="true" />
              )}
              <span>
                {loadingMode === 'demo'
                  ? 'Preparando demo...'
                  : 'Explorar demo interactiva'}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="min-h-12 w-full bg-background/80 px-6 text-sm font-medium sm:h-11 sm:min-h-0 sm:w-auto"
            >
              {loadingMode === 'google' ? (
                <Loader2Icon
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-4"
                >
                  <path
                    d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                    fill="currentColor"
                  />
                </svg>
              )}
              <span>
                {loadingMode === 'google' ? 'Conectando...' : 'Iniciar sesión'}
              </span>
            </Button>
          </div>

          <p className="mt-3.5 max-w-md text-xs leading-relaxed text-muted-foreground">
            La demo no requiere registro, incluye datos realistas en COP y se
            limpia automáticamente al salir o tras 24 horas.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex w-full max-w-md items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-left text-xs text-destructive"
            >
              <AlertCircleIcon
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Crisp product preview showcase */}
        <div
          aria-label="Vista previa del panel financiero de aldia"
          className="mx-auto mt-12 max-w-4xl rounded-2xl border border-border/80 bg-card/90 p-3 shadow-lg shadow-zinc-950/5 ring-1 ring-foreground/5 backdrop-blur-sm sm:mt-16 sm:p-5 dark:shadow-black/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="size-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="size-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                <span className="size-2.5 rounded-full bg-primary/70" />
              </div>
              <span className="truncate font-mono text-xs text-muted-foreground">
                aldia / dashboard
              </span>
            </div>
            <Badge
              variant="secondary"
              className="border border-primary/20 bg-primary/10 font-mono text-[11px] text-primary"
            >
              Datos de muestra · COP
            </Badge>
          </div>

          {/* KPI strip */}
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-border/70 bg-background/80 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Capital vivo activo
              </p>
              <p className="mt-1 font-mono text-xl font-bold tracking-tight text-foreground tabular-nums">
                $ 6.450.000
              </p>
              <p className="mt-1 text-xs text-primary">
                3 préstamos · 0 vencidos
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-border/70 bg-background/80 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Cobro esperado del mes
              </p>
              <p className="mt-1 font-mono text-xl font-bold tracking-tight text-foreground tabular-nums">
                $ 1.180.000
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                68% recaudado este periodo
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-border/70 bg-background/80 p-3.5">
              <p className="text-xs font-medium text-muted-foreground">
                Servicios del mes
              </p>
              <p className="mt-1 font-mono text-xl font-bold tracking-tight text-foreground tabular-nums">
                $ 1.439.900
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                2 al día · 2 próximos
              </p>
            </div>
          </div>

          {/* Lower preview split */}
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="min-w-0 rounded-xl border border-border/70 bg-background/80 p-3.5 md:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <CalendarClockIcon
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <p className="truncate text-xs font-semibold text-foreground">
                    Radar próximos 7 días
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  3 eventos
                </span>
              </div>

              <ul className="mt-3 space-y-2">
                {PREVIEW_RADAR_ITEMS.map((item) => (
                  <li
                    key={item.title}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {item.meta}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-foreground tabular-nums">
                      {item.amount}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border/70 bg-background/80 p-3.5 md:col-span-5">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Share2Icon
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-foreground">
                    Estado de cuenta WhatsApp
                  </p>
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/8 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-primary">
                      Tarjeta PNG · 3x Retina
                    </span>
                    <CheckCircle2Icon
                      className="size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    Resumen visual del saldo, historial de abonos y próxima
                    cuota listo para compartir desde el móvil.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <BellRingIcon
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">
                      Web Push + Vercel Cron
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      VAPID · Diario 08:00 COT
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-medium text-primary">
                  Activo
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
