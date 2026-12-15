'use client'

import { useTransition } from 'react'
import { FlaskConicalIcon, Loader2Icon, LogOutIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ExitDemoSessionUseCase } from '@/features/auth/application/exit-demo-session.use-case'
import { firebaseClientAuthAdapter } from '@/features/auth/infrastructure/firebase-client-auth.adapter'
import { firebaseClientDemoStorageCleanup } from '@/features/demo/infrastructure/firebase-client-demo-storage.cleanup'
import {
  completeDemoLogoutAction,
  purgeCurrentDemoDataAction,
} from '@/features/demo/presentation/actions/demo.actions'

export function DemoBanner() {
  const [isPending, startTransition] = useTransition()

  function handleExitDemo() {
    startTransition(async () => {
      const exitDemo = new ExitDemoSessionUseCase({
        cleanupDemoStorage: () =>
          firebaseClientDemoStorageCleanup.deleteCurrentUserStorageFiles(),
        purgeDemoData: purgeCurrentDemoDataAction,
        clientAuth: firebaseClientAuthAdapter,
        completeDemoLogout: completeDemoLogoutAction,
      })
      await exitDemo.execute()
    })
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2.5 border-b border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-950 md:gap-2 md:rounded-t-xl md:py-2 md:text-xs lg:px-6 dark:border-amber-400/20 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <div className="flex items-center gap-2">
        <FlaskConicalIcon
          className="size-3.5 shrink-0 text-amber-700 dark:text-amber-300"
          aria-hidden="true"
        />
        <p className="leading-snug">
          <span className="font-semibold">Modo Demo</span> — Estás explorando un
          entorno de prueba con datos ficticios
        </p>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleExitDemo}
        disabled={isPending}
        className="min-h-11 border-amber-500/35 bg-background/80 px-3 text-sm text-amber-950 hover:bg-background md:h-7 md:min-h-0 md:px-2.5 md:text-xs dark:border-amber-400/30 dark:bg-background/40 dark:text-amber-100 dark:hover:bg-background/60"
      >
        {isPending ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <LogOutIcon className="size-3.5" aria-hidden="true" />
        )}
        <span>{isPending ? 'Saliendo...' : 'Salir de la demo'}</span>
      </Button>
    </div>
  )
}
