'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from 'cn'
import { signInWithPopup, signOut } from 'firebase/auth'
import { Loader2Icon, SparklesIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldSeparator,
} from '@/components/ui/field'
import { StartDemoSessionUseCase } from '@/features/auth/application/start-demo-session.use-case'
import {
  firebaseClientAuthAdapter,
  sessionApiExchangeClient,
} from '@/features/auth/infrastructure/firebase-client-auth.adapter'
import { auth, googleProvider } from '@/lib/firebase'
import { AldiaLogo } from '@/shared/components/aldia-logo'

function getAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Cancelaste el inicio de sesión.'
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente. Permite las ventanas emergentes e inténtalo de nuevo.'
    case 'auth/network-request-failed':
      return 'Error de conexión. Revisa tu internet e inténtalo de nuevo.'
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'El modo demo no está habilitado en este entorno en este momento.'
    default:
      if (error instanceof Error && error.message && !code) {
        return error.message
      }
      return 'No se pudo iniciar sesión. Inténtalo de nuevo.'
  }
}

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const router = useRouter()
  const [loadingMode, setLoadingMode] = useState<'google' | 'demo' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isLoading = loadingMode !== null

  async function handleGoogleSignIn() {
    setLoadingMode('google')
    setError(null)

    try {
      const result = await signInWithPopup(auth, googleProvider)
      const idToken = await result.user.getIdToken()

      const response = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      })

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        console.error('[/api/auth/session]', response.status, data)
        await signOut(auth).catch(() => {})
        setError(
          response.status === 403
            ? 'Tu correo no está autorizado. Contacta al administrador.'
            : response.status === 500
              ? 'El servidor no está configurado correctamente.'
              : 'No se pudo iniciar sesión. Inténtalo de nuevo.'
        )
        return
      }

      router.push('/')
      router.refresh()
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setLoadingMode(null)
    }
  }

  async function handleStartDemo() {
    setLoadingMode('demo')
    setError(null)

    try {
      const startDemoSession = new StartDemoSessionUseCase({
        clientAuth: firebaseClientAuthAdapter,
        sessionExchange: sessionApiExchangeClient,
      })

      await startDemoSession.execute()

      router.push('/')
      router.refresh()
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setLoadingMode(null)
    }
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <FieldGroup>
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex flex-col items-center gap-2 font-medium">
            <AldiaLogo className="size-12 shadow-xs" />
            <span className="sr-only">aldia</span>
          </div>
          <h1 className="text-xl font-bold">Bienvenido a aldia</h1>
        </div>

        <Field>
          <Button
            variant="outline"
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
              <path
                d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                fill="currentColor"
              />
            </svg>
            {loadingMode === 'google'
              ? 'Conectando...'
              : 'Continuar con Google'}
          </Button>
        </Field>

        <FieldSeparator>o prueba sin registrarte</FieldSeparator>

        <Field>
          <Button
            variant="secondary"
            type="button"
            onClick={handleStartDemo}
            disabled={isLoading}
            className="border border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 dark:border-primary/30 dark:bg-primary/15 dark:hover:bg-primary/25"
          >
            {loadingMode === 'demo' ? (
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <SparklesIcon className="size-4" aria-hidden="true" />
            )}
            {loadingMode === 'demo'
              ? 'Preparando demo...'
              : 'Explorar demo interactiva'}
          </Button>
          <FieldDescription className="text-center text-xs">
            Incluye datos de ejemplo en COP y se reinicia automáticamente cada
            24 horas.
          </FieldDescription>
          {error && <FieldError>{error}</FieldError>}
        </Field>
      </FieldGroup>
    </div>
  )
}
