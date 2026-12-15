import { Suspense } from 'react'

import { AppSidebar } from '@/components/app-sidebar'
import { BottomNav } from '@/components/bottom-nav'
import { NavUser } from '@/components/nav-user'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { getCurrentUser } from '@/lib/auth'
import { DemoBanner } from '@/shared/ui/demo-banner'

async function SidebarUserFooter() {
  const user = await getCurrentUser()
  return user ? <NavUser user={user} /> : null
}

async function DemoBannerSlot() {
  const user = await getCurrentUser()
  return user?.isDemo ? <DemoBanner /> : null
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 72)',
          '--header-height': 'calc(var(--spacing) * 12)',
        } as React.CSSProperties
      }
    >
      <AppSidebar
        variant="inset"
        footer={
          <Suspense fallback={null}>
            <SidebarUserFooter />
          </Suspense>
        }
      />
      <SidebarInset className="pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-8">
        <Suspense fallback={null}>
          <DemoBannerSlot />
        </Suspense>
        {children}
      </SidebarInset>
      <BottomNav />
    </SidebarProvider>
  )
}
