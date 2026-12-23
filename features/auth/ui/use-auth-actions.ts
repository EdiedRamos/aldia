'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signInWithPopup, signOut } from 'firebase/auth'

import { StartDemoSessionUseCase } from '@/features/auth/application/start-demo-session.use-case'
import {
  firebaseClientAuthAdapter,
  sessionApiExchangeClient,
} from '@/features/auth/infrastructure/firebase-client-auth.adapter'
import { auth, googleProvider } from '@/lib/firebase'

export type AuthLoadingMode = 'google' | 'demo' | null

export function getAuthErrorMessage(error: unknown): string {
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

export function useAuthActions(redirectTo: string = '/dashboard') {
  const router = useRouter()
  const [loadingMode, setLoadingMode] = useState<AuthLoadingMode>(null)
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
            ? 'Tu correo no está autorizado. Contacta al administrador o explora la demo interactiva.'
            : response.status === 500
              ? 'El servidor no está configurado correctamente.'
              : 'No se pudo iniciar sesión. Inténtalo de nuevo.'
        )
        return
      }

      router.push(redirectTo)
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

      router.push(redirectTo)
      router.refresh()
    } catch (err) {
      setError(getAuthErrorMessage(err))
    } finally {
      setLoadingMode(null)
    }
  }

  return {
    loadingMode,
    isLoading,
    error,
    clearError: () => setError(null),
    handleGoogleSignIn,
    handleStartDemo,
  }
}
