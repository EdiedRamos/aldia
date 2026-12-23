import Link from 'next/link'
import { ArrowUpRightIcon } from 'lucide-react'

import { LANDING_LINKS } from '@/features/landing/config/landing-links'
import { AldiaLogo } from '@/shared/components/aldia-logo'

export function LandingFooter() {
  return (
    <footer className="border-t border-border/60 bg-muted/20 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <AldiaLogo className="size-6" />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-foreground">
              aldia
            </p>
            <p className="text-xs text-muted-foreground">
              Finanzas personales, préstamos y servicios siempre al día.
            </p>
          </div>
        </div>

        <nav
          aria-label="Enlaces del pie de página"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground"
        >
          <a
            href={LANDING_LINKS.githubRepo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>GitHub</span>
            <ArrowUpRightIcon className="size-3" aria-hidden="true" />
          </a>
          <a
            href={LANDING_LINKS.adrsIndex}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>ADRs</span>
            <ArrowUpRightIcon className="size-3" aria-hidden="true" />
          </a>
          <Link
            href="/login"
            className="transition-colors hover:text-foreground"
          >
            Iniciar sesión
          </Link>
        </nav>
      </div>
    </footer>
  )
}
