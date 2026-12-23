import {
  ArrowUpRightIcon,
  BookOpenIcon,
  DatabaseZapIcon,
  FileCode2Icon,
  LayersIcon,
  LockKeyholeIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { LANDING_LINKS } from '@/features/landing/config/landing-links'

const DEMO_ISOLATION_PILLARS = [
  {
    title: 'Aislamiento estricto por UID anónimo',
    description:
      'Cada visitante obtiene una identidad efímera de Firebase Auth y una sesión JWT HttpOnly; firestore.rules y storage.rules bloquean cualquier cruce entre usuarios.',
    icon: LockKeyholeIcon,
  },
  {
    title: 'Seed determinista en COP',
    description:
      'SeedDemoWorkspaceUseCase crea contactos, préstamos y servicios de ejemplo solo si el espacio está vacío, listo para editar o probar pagos sin riesgo.',
    icon: DatabaseZapIcon,
  },
  {
    title: 'Auto-limpieza en Firestore, Storage y Auth',
    description:
      'Al salir de la demo se purgan todos los documentos, adjuntos y la cuenta anónima. Además, sesiones expiradas (>24 h) se depuran para proteger cuotas.',
    icon: Trash2Icon,
  },
] as const

const TECH_STACK = [
  'Next.js 16',
  'React 19',
  'TypeScript',
  'Tailwind CSS v4',
  'Clean Architecture',
  'Firebase Auth',
  'Cloud Firestore',
  'Firebase Storage',
  'Web Push (VAPID)',
  'Vercel Cron',
  'Zod',
  'Vitest',
  'PWA',
] as const

export function LandingEngineering() {
  return (
    <section
      id="entorno-demo"
      aria-labelledby="engineering-heading"
      className="border-t border-border/60 py-16 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            Ingeniería y seguridad
          </p>
          <h2
            id="engineering-heading"
            className="mt-2 text-2xl font-bold tracking-tight text-balance text-foreground sm:text-3xl"
          >
            Arquitectura preparada para producción a $0 costo operativo
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Decisiones documentadas en ADRs, aislamiento real por usuario y un
            entorno de demostración efímero diseñado para proteger datos y
            cuotas.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Isolated Demo Environment card */}
          <Card className="border border-border/70 bg-card/90 ring-0">
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <ShieldCheckIcon className="size-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-lg font-semibold tracking-tight">
                    Entorno Demo Aislado
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Sandbox real con control de seguridad y cuotas
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <ul className="space-y-3.5">
                {DEMO_ISOLATION_PILLARS.map((pillar) => {
                  const Icon = pillar.icon
                  return (
                    <li key={pillar.title} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-foreground">
                          {pillar.title}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                          {pillar.description}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border/70 bg-muted/40 p-2 text-center sm:gap-2 sm:p-2.5">
                <div className="min-w-0 rounded-lg bg-background/80 px-1.5 py-2 sm:px-2">
                  <p className="font-mono text-[11px] font-semibold text-primary">
                    01 · Auth
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    UID anónimo
                  </p>
                </div>
                <div className="min-w-0 rounded-lg bg-background/80 px-1.5 py-2 sm:px-2">
                  <p className="font-mono text-[11px] font-semibold text-primary">
                    02 · Seed
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    Datos COP
                  </p>
                </div>
                <div className="min-w-0 rounded-lg bg-background/80 px-1.5 py-2 sm:px-2">
                  <p className="font-mono text-[11px] font-semibold text-primary">
                    03 · Purga
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    Salir / 24h
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Stack & Architecture card */}
          <Card
            id="arquitectura"
            className="justify-between border border-border/70 bg-card/90 ring-0"
          >
            <CardHeader className="gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <LayersIcon className="size-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-lg font-semibold tracking-tight">
                    Stack y Arquitectura
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Vertical slices en 4 capas: domain, application,
                    infrastructure y presentation
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              <div>
                <p className="mb-2.5 font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Stack tecnológico
                </p>
                <div className="flex flex-wrap gap-2">
                  {TECH_STACK.map((tech) => (
                    <Badge
                      key={tech}
                      variant="secondary"
                      className="h-auto rounded-md border border-border/70 bg-muted/60 px-2.5 py-1 font-mono text-xs font-medium text-foreground"
                    >
                      {tech}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-muted/35 p-3.5">
                <p className="font-mono text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Decisiones documentadas (ADRs)
                </p>
                <ul className="mt-2 space-y-1.5">
                  {LANDING_LINKS.highlightedAdrs.map((adr) => (
                    <li key={adr.id}>
                      <a
                        href={adr.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
                      >
                        <span className="min-w-0 truncate">
                          <span className="mr-1.5 font-mono font-semibold text-primary">
                            {adr.id}
                          </span>
                          {adr.title}
                        </span>
                        <ArrowUpRightIcon
                          className="size-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <a
                  href={LANDING_LINKS.githubRepo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: 'outline',
                    className:
                      'min-h-11 w-full justify-center sm:h-9 sm:min-h-0 sm:flex-1',
                  })}
                >
                  <FileCode2Icon className="size-4" aria-hidden="true" />
                  <span>Código en GitHub</span>
                  <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
                </a>

                <a
                  href={LANDING_LINKS.adrsIndex}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: 'secondary',
                    className:
                      'min-h-11 w-full justify-center sm:h-9 sm:min-h-0 sm:flex-1',
                  })}
                >
                  <BookOpenIcon className="size-4" aria-hidden="true" />
                  <span>Explorar ADRs</span>
                  <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}
