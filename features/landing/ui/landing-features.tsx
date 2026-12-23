import {
  BanknoteIcon,
  BellRingIcon,
  CalendarClockIcon,
  Share2Icon,
} from 'lucide-react'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

const FEATURES = [
  {
    title: 'Gestión de préstamos',
    description:
      'Controla capital vivo, intereses rotativos o cuotas fijas, abonos libres, refinanciación y anulaciones auditadas con recálculo determinista.',
    meta: '5 modelos de interés',
    icon: BanknoteIcon,
  },
  {
    title: 'Servicios y radar de 7 días',
    description:
      'Organiza servicios y arriendos con cobertura multi-periodo, códigos de referencia dinámicos y un radar unificado de los próximos 7 días.',
    meta: 'Pagos adelantados · Calendario',
    icon: CalendarClockIcon,
  },
  {
    title: 'Estado de cuenta para WhatsApp',
    description:
      'Genera tarjetas de estado de cuenta en imagen PNG de alta nitidez directo en el navegador y compártelas por WhatsApp a $0 costo.',
    meta: 'PNG 3x client-side · UTF-8',
    icon: Share2Icon,
  },
  {
    title: 'Recordatorios Web Push nativos',
    description:
      'Recibe alertas automáticas en móvil y escritorio con Web Push (VAPID), Service Worker propio y evaluación diaria idempotente en Vercel Cron.',
    meta: 'VAPID · Vercel Cron',
    icon: BellRingIcon,
  },
] as const

export function LandingFeatures() {
  return (
    <section
      id="funciones"
      aria-labelledby="features-heading"
      className="border-t border-border/60 bg-muted/25 py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            Características principales
          </p>
          <h2
            id="features-heading"
            className="mt-2 text-2xl font-bold tracking-tight text-balance text-foreground sm:text-3xl"
          >
            Diseñada para resolver finanzas reales, de punta a punta
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Cada módulo combina reglas de dominio verificables con una
            experiencia mobile-first pensada para uso diario.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <Card
                key={feature.title}
                className="justify-between border border-border/60 bg-card/90 ring-0 transition-colors hover:border-primary/40"
              >
                <CardHeader className="gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <CardTitle className="text-base font-semibold tracking-tight">
                      {feature.title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="pt-1">
                  <span className="inline-flex rounded-md bg-muted px-2 py-1 font-mono text-[11px] font-medium text-muted-foreground">
                    {feature.meta}
                  </span>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}
