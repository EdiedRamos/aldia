'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useRouter } from 'next/navigation'

import { StartDemoSessionUseCase } from '@/features/auth/application/start-demo-session.use-case'
import {
  firebaseClientAuthAdapter,
  sessionApiExchangeClient,
} from '@/features/auth/infrastructure/firebase-client-auth.adapter'
import {
  getGoogleRedirectResult,
  hasGoogleRedirectPending,
  setGoogleRedirectPending,
  signInWithGoogle,
  signOutGoogleClient,
  subscribeGoogleRedirectPending,
} from '@/features/auth/infrastructure/firebase-google-auth.service'
import { auth } from '@/lib/firebase'

export type AuthLoadingMode = 'google' | 'demo' | null

function getServerRedirectPendingSnapshot(): boolean {
  return false
}

export function getAuthErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/redirect-cancelled-by-user':
      return 'Cancelaste el inicio de sesión.'
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente. Permite las ventanas emergentes e inténtalo de nuevo.'
    case 'auth/network-request-failed':
      return 'Error de conexión. Revisa tu internet e inténtalo de nuevo.'
    case 'auth/account-exists-with-different-credential':
      return 'Ya existe una cuenta asociada a este correo con otro método de acceso.'
    case 'auth/redirect-operation-pending':
      return 'Ya hay un inicio de sesión en curso. Espera un momento e inténtalo de nuevo.'
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado para iniciar sesión.'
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

export function useAuthActions(redirectTo: string = '/dashboard') {
  const router = useRouter()
  const routerRef = useRef(router)
  const redirectToRef = useRef(redirectTo)
  const [loadingMode, setLoadingMode] = useState<AuthLoadingMode>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    routerRef.current = router
    redirectToRef.current = redirectTo
  }, [router, redirectTo])

  const isRedirectPending = useSyncExternalStore(
    subscribeGoogleRedirectPending,
    hasGoogleRedirectPending,
    getServerRedirectPendingSnapshot
  )

  const effectiveLoadingMode: AuthLoadingMode =
    loadingMode ?? (isRedirectPending ? 'google' : null)
  const isLoading = effectiveLoadingMode !== null

  const exchangeGoogleIdToken = useCallback(async (idToken: string) => {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    })

    if (!response.ok) {
      const data = await response.json().catch(() => null)
      console.error('[/api/auth/session]', response.status, data)
      await signOutGoogleClient()
      setError(
        response.status === 403
          ? 'Tu correo no está autorizado. Contacta al administrador o explora la demo interactiva.'
          : response.status === 500
            ? 'El servidor no está configurado correctamente.'
            : 'No se pudo iniciar sesión. Inténtalo de nuevo.'
      )
      return false
    }

    routerRef.current.push(redirectToRef.current)
    routerRef.current.refresh()
    return true
  }, [])

  useEffect(() => {
    let cancelled = false

    async function resumeRedirectAndWarmAuth() {
      const wasRedirectPending = hasGoogleRedirectPending()
      let navigated = false

      try {
        // Calling getRedirectResult on mount both completes a fallback redirect
        // sign-in AND eagerly initializes Firebase's auth iframe so subsequent
        // signInWithPopup clicks open synchronously inside the user gesture.
        const result = await getGoogleRedirectResult()
        if (cancelled) return

        const authenticatedUser =
          result?.user ??
          (wasRedirectPending &&
          auth.currentUser &&
          !auth.currentUser.isAnonymous
            ? auth.currentUser
            : null)

        if (!authenticatedUser) {
          if (wasRedirectPending) {
            setGoogleRedirectPending(false)
            setError(
              'No se pudo completar el inicio de sesión tras la redirección. Si tu navegador bloquea cookies de terceros, intenta desde Chrome o Safari.'
            )
          }
          return
        }

        setLoadingMode('google')
        setGoogleRedirectPending(false)
        setError(null)

        const idToken = await authenticatedUser.getIdToken()
        if (cancelled) return

        navigated = await exchangeGoogleIdToken(idToken)
      } catch (err) {
        if (cancelled) return
        setGoogleRedirectPending(false)
        setError(getAuthErrorMessage(err))
      } finally {
        if (!cancelled && !navigated) {
          setLoadingMode((current) => (current === 'google' ? null : current))
        }
      }
    }

    void resumeRedirectAndWarmAuth()

    return () => {
      cancelled = true
    }
  }, [exchangeGoogleIdToken])

  async function handleGoogleSignIn() {
    if (isLoading) return

    setLoadingMode('google')
    setError(null)

    let keepLoading = false

    try {
      const result = await signInWithGoogle()
      if (!result) {
        keepLoading = true
        return
      }

      const idToken = await result.user.getIdToken()
      keepLoading = await exchangeGoogleIdToken(idToken)
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      if (!keepLoading) {
        setLoadingMode(null)
      }
    }
  }

  async function handleStartDemo() {
    if (isLoading) return

    setLoadingMode('demo')
    setError(null)

    try {
      const startDemoSession = new StartDemoSessionUseCase({
        clientAuth: firebaseClientAuthAdapter,
        sessionExchange: sessionApiExchangeClient,
      })

      await startDemoSession.execute()

      router.push(redirectTo)
      router.refresh()
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setLoadingMode(null)
    }
  }

  return {
    loadingMode: effectiveLoadingMode,
    isLoading,
    error,
    clearError: () => setError(null),
    handleGoogleSignIn,
    handleStartDemo,
  }
}
