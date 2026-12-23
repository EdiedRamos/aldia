import Link from 'next/link'
import { ArrowRightIcon } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { AldiaLogo } from '@/shared/components/aldia-logo'
import { ThemeToggle } from '@/shared/ui/theme-toggle'

const NAV_LINKS = [
  { label: 'Funciones', href: '#funciones' },
  { label: 'Entorno Demo', href: '#entorno-demo' },
  { label: 'Arquitectura', href: '#arquitectura' },
] as const

export function LandingNavbar() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md supports-backdrop-filter:bg-background/75">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="aldia — Inicio"
        >
          <AldiaLogo className="size-7 shadow-xs" />
          <span className="text-base font-semibold tracking-tight text-foreground">
            aldia
          </span>
        </Link>

        <nav
          aria-label="Secciones de la página"
          className="hidden items-center gap-6 md:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <Link
            href="/login"
            className={buttonVariants({
              variant: 'outline',
              size: 'sm',
              className: 'min-h-10 px-3 text-sm md:h-8 md:min-h-0',
            })}
          >
            <span>Acceder</span>
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  )
}
