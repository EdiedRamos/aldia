import Link from 'next/link'

import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { AldiaLogo } from '@/shared/components/aldia-logo'

interface Props {
  title: string
}

export function SiteHeader({ title }: Props) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <Link
          href="/"
          aria-label="Ir al inicio de aldia"
          className="mr-1 flex items-center md:hidden"
        >
          <AldiaLogo className="size-6" />
        </Link>
        <h1 className="text-base font-medium">{title}</h1>
      </div>
    </header>
  )
}
