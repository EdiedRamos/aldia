'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from 'cn'
import { Banknote, Home, ReceiptText, Users } from 'lucide-react'

const BOTTOM_NAV_ITEMS = [
  {
    label: 'Inicio',
    href: '/',
    icon: Home,
  },
  {
    label: 'Préstamos',
    href: '/prestamos',
    icon: Banknote,
  },
  {
    label: 'Servicios',
    href: '/servicios',
    icon: ReceiptText,
  },
  {
    label: 'Contactos',
    href: '/contactos',
    icon: Users,
  },
] as const

export function BottomNav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md supports-backdrop-filter:bg-background/80 md:hidden"
    >
      <ul className="grid h-16 grid-cols-4 items-center px-1.5">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname === item.href || pathname.startsWith(`${item.href}/`)
          const Icon = item.icon

          return (
            <li key={item.href} className="flex h-full items-center">
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                    isActive && 'bg-primary/12 dark:bg-primary/20'
                  )}
                >
                  <Icon
                    className={cn(
                      'size-5 transition-transform',
                      isActive && 'scale-105 stroke-[2.25]'
                    )}
                    aria-hidden="true"
                  />
                </span>
                <span className="truncate leading-none">{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
