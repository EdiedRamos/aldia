'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  Banknote,
  Bot,
  LayoutDashboardIcon,
  ReceiptText,
  Users,
} from 'lucide-react'

import { NavMain, type NavMainItem } from '@/components/nav-main'
import { NavUser } from '@/components/nav-user'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { AldiaLogo } from '@/shared/components/aldia-logo'

const NAV_MAIN_ITEMS: NavMainItem[] = [
  {
    title: 'Dashboard',
    url: '/dashboard',
    icon: <LayoutDashboardIcon />,
  },
  {
    title: 'Contactos',
    url: '/contactos',
    icon: <Users />,
  },
  {
    title: 'Préstamos',
    url: '/prestamos',
    icon: <Banknote />,
  },
  {
    title: 'Servicios',
    url: '/servicios',
    icon: <ReceiptText />,
  },
  {
    title: 'Bot de WhatsApp',
    icon: <Bot />,
    disabled: true,
    badgeLabel: 'Próximamente',
  },
]

export function AppSidebar({
  user,
  footer,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user?: {
    name: string
    email: string
    avatar: string
  } | null
  footer?: React.ReactNode
}) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
              render={<Link href="/dashboard" />}
            >
              <AldiaLogo className="size-6!" />
              <span className="text-base font-semibold tracking-tight">
                aldia
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={NAV_MAIN_ITEMS} />
      </SidebarContent>
      <SidebarFooter>
        {footer ?? (user ? <NavUser user={user} /> : null)}
      </SidebarFooter>
    </Sidebar>
  )
}
