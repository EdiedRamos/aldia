'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from 'cn'
import { BellIcon, LogOutIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { UserAvatar } from '@/components/user-avatar'
import { ExitDemoSessionUseCase } from '@/features/auth/application/exit-demo-session.use-case'
import { logoutAction } from '@/features/auth/presentation/actions/auth.actions'
import {
  completeDemoLogoutAction,
  purgeCurrentDemoDataAction,
} from '@/features/demo/presentation/actions/demo.actions'

export function MobileNotificationsButton() {
  const pathname = usePathname()
  const isActive =
    pathname === '/notificaciones' || pathname.startsWith('/notificaciones/')

  return (
    <Button
      variant="ghost"
      size="icon"
      nativeButton={false}
      aria-label="Notificaciones"
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'md:hidden',
        isActive
          ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
          : 'text-muted-foreground hover:text-foreground'
      )}
      render={<Link href="/notificaciones" />}
    >
      <BellIcon className="size-5" aria-hidden="true" />
      <span className="sr-only">Notificaciones</span>
    </Button>
  )
}

export function MobileUserMenu({
  user,
}: {
  user: {
    name: string
    email: string
    avatar: string
    isDemo?: boolean
  }
}) {
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleConfirmLogout() {
    startTransition(async () => {
      if (user.isDemo) {
        const [
          { firebaseClientAuthAdapter },
          { firebaseClientDemoStorageCleanup },
        ] = await Promise.all([
          import('@/features/auth/infrastructure/firebase-client-auth.adapter'),
          import('@/features/demo/infrastructure/firebase-client-demo-storage.cleanup'),
        ])
        const exitDemo = new ExitDemoSessionUseCase({
          cleanupDemoStorage: () =>
            firebaseClientDemoStorageCleanup.deleteCurrentUserStorageFiles(),
          purgeDemoData: purgeCurrentDemoDataAction,
          clientAuth: firebaseClientAuthAdapter,
          completeDemoLogout: completeDemoLogoutAction,
        })
        await exitDemo.execute()
        return
      }

      await logoutAction()
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Menú de perfil de ${user.name}`}
              className="rounded-full md:hidden"
            />
          }
        >
          <UserAvatar
            name={user.name}
            photoUrl={user.avatar}
            size="sm"
            className="size-8 ring-1 ring-border"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-60"
          side="bottom"
          align="end"
          sideOffset={6}
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2.5 px-2 py-2 text-left text-sm">
                <UserAvatar name={user.name} photoUrl={user.avatar} />
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium text-foreground">
                    {user.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </span>
                </div>
              </div>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem render={<Link href="/notificaciones" />}>
              <BellIcon />
              Notificaciones
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setLogoutOpen(true)}
          >
            <LogOutIcon />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title="¿Cerrar sesión?"
        description="Se cerrará tu sesión y volverás a la pantalla de inicio de sesión."
        confirmLabel={isPending ? 'Cerrando sesión...' : 'Cerrar sesión'}
        cancelLabel="Cancelar"
        variant="destructive"
        isLoading={isPending}
        onConfirm={handleConfirmLogout}
      />
    </>
  )
}
