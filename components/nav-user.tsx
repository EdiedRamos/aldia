'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import {
  BadgeCheckIcon,
  BellIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
} from 'lucide-react'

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
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserAvatar } from '@/components/user-avatar'
import { ExitDemoSessionUseCase } from '@/features/auth/application/exit-demo-session.use-case'
import { logoutAction } from '@/features/auth/presentation/actions/auth.actions'
import {
  completeDemoLogoutAction,
  purgeCurrentDemoDataAction,
} from '@/features/demo/presentation/actions/demo.actions'

export function NavUser({
  user,
}: {
  user: {
    name: string
    email: string
    avatar: string
    isDemo?: boolean
  }
}) {
  const { isMobile, setOpenMobile } = useSidebar()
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
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  size="lg"
                  className="aria-expanded:bg-muted"
                />
              }
            >
              <UserAvatar name={user.name} photoUrl={user.avatar} />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs">{user.email}</span>
              </div>
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-fit"
              side={isMobile ? 'bottom' : 'right'}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuGroup>
                <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                    <UserAvatar name={user.name} photoUrl={user.avatar} />
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">{user.name}</span>
                      <span className="truncate text-xs">{user.email}</span>
                    </div>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem>
                  <BadgeCheckIcon />
                  Cuenta
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link href="/notificaciones" />}
                  onClick={() => {
                    if (isMobile) {
                      setOpenMobile(false)
                    }
                  }}
                >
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
        </SidebarMenuItem>
      </SidebarMenu>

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
