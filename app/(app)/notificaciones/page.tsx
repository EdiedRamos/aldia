import { Suspense } from 'react'
import { redirect } from 'next/navigation'

import { SiteHeader } from '@/components/site-header'
import { Skeleton } from '@/components/ui/skeleton'
import { NotificationsSettingsView } from '@/features/notifications/ui/notifications-settings-view'
import { getCurrentUser } from '@/lib/auth'

async function NotificationsSettingsLoader() {
  const user = await getCurrentUser()

  if (!user || !user.uid) {
    redirect('/login')
  }

  return <NotificationsSettingsView isDemo={Boolean(user.isDemo)} />
}

function NotificationsSettingsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 lg:p-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-24 rounded-xl" />
    </div>
  )
}

export default function NotificacionesPage() {
  return (
    <>
      <SiteHeader title="Notificaciones" />
      <Suspense fallback={<NotificationsSettingsSkeleton />}>
        <NotificationsSettingsLoader />
      </Suspense>
    </>
  )
}
