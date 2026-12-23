import { Suspense } from 'react'
import Link from 'next/link'

import {
  MobileNotificationsButton,
  MobileUserMenu,
} from '@/components/mobile-header-actions'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { getCurrentUser } from '@/lib/auth'
import { AldiaLogo } from '@/shared/components/aldia-logo'
import { ThemeToggle } from '@/shared/ui/theme-toggle'

interface Props {
  title: string
}

async function HeaderMobileUserSlot() {
  const user = await getCurrentUser()
  return user ? <MobileUserMenu user={user} /> : null
}

export function SiteHeader({ title }: Props) {
  return (
    <header className="sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm transition-[width,height] ease-linear supports-backdrop-filter:bg-background/80 md:rounded-t-xl">
      <div className="flex h-14 w-full items-center gap-1.5 px-4 md:h-(--header-height) md:gap-1 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
        <Separator
          orientation="vertical"
          className="mx-2 hidden h-4 data-vertical:self-auto md:block"
        />
        <Link
          href="/dashboard"
          aria-label="Ir al inicio de aldia"
          className="mr-1 flex shrink-0 items-center md:hidden"
        >
          <AldiaLogo className="size-6" />
        </Link>
        <h1 className="truncate text-lg font-semibold tracking-tight md:text-base md:font-medium md:tracking-normal">
          {title}
        </h1>
        <div className="ml-auto flex items-center gap-0.5 md:gap-0">
          <MobileNotificationsButton />
          <ThemeToggle />
          <Suspense
            fallback={<div className="size-11 md:hidden" aria-hidden="true" />}
          >
            <HeaderMobileUserSlot />
          </Suspense>
        </div>
      </div>
    </header>
  )
}
