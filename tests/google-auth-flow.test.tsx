// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UserCredential } from 'firebase/auth'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  getRedirectResult: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
  signInAnonymously: vi.fn(),
  deleteCurrentAnonymousUser: vi.fn(),
  signOutClient: vi.fn(),
  createSessionFromIdToken: vi.fn(),
  auth: {
    config: {
      authDomain: 'aldia.example.com',
    },
    authStateReady: vi.fn(),
    currentUser: null as null | {
      isAnonymous?: boolean
      getIdToken: () => Promise<string>
    },
  },
  googleProvider: { providerId: 'google.com' },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    refresh: mocks.refresh,
  }),
}))

vi.mock('firebase/auth', () => ({
  getRedirectResult: mocks.getRedirectResult,
  signInWithPopup: mocks.signInWithPopup,
  signInWithRedirect: mocks.signInWithRedirect,
  signOut: mocks.signOut,
}))

vi.mock('@/lib/firebase', () => ({
  auth: mocks.auth,
  googleProvider: mocks.googleProvider,
}))

vi.mock('@/features/auth/infrastructure/firebase-client-auth.adapter', () => ({
  firebaseClientAuthAdapter: {
    signInAnonymously: mocks.signInAnonymously,
    deleteCurrentAnonymousUser: mocks.deleteCurrentAnonymousUser,
    signOut: mocks.signOutClient,
  },
  sessionApiExchangeClient: {
    createSessionFromIdToken: mocks.createSessionFromIdToken,
  },
}))

import {
  getGoogleRedirectResult,
  hasGoogleRedirectPending,
  setGoogleRedirectPending,
  signInWithGoogle,
} from '@/features/auth/infrastructure/firebase-google-auth.service'
import { LoginForm } from '@/features/auth/ui/login-form'
import { getAuthErrorMessage } from '@/features/auth/ui/use-auth-actions'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Google auth popup-to-redirect fallback service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.sessionStorage.clear()
    mocks.auth.currentUser = null
    mocks.auth.authStateReady.mockResolvedValue(undefined)
    mocks.getRedirectResult.mockResolvedValue(null)
    mocks.signInWithRedirect.mockResolvedValue(undefined)
    mocks.signOut.mockResolvedValue(undefined)
  })

  it('uses signInWithPopup as the primary sign-in method', async () => {
    const credential = {
      user: { getIdToken: vi.fn().mockResolvedValue('popup-token') },
    } as unknown as UserCredential
    mocks.signInWithPopup.mockResolvedValue(credential)

    const result = await signInWithGoogle()

    expect(result).toBe(credential)
    expect(mocks.signInWithPopup).toHaveBeenCalledWith(
      mocks.auth,
      mocks.googleProvider
    )
    expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
    expect(hasGoogleRedirectPending()).toBe(false)
  })

  it.each(['auth/popup-blocked', 'auth/cancelled-popup-request'])(
    'falls back to signInWithRedirect and returns null when popup fails with %s',
    async (code) => {
      mocks.signInWithPopup.mockRejectedValue({ code })

      const result = await signInWithGoogle()

      expect(result).toBeNull()
      expect(mocks.signInWithPopup).toHaveBeenCalledTimes(1)
      expect(mocks.signInWithRedirect).toHaveBeenCalledWith(
        mocks.auth,
        mocks.googleProvider
      )
      expect(hasGoogleRedirectPending()).toBe(true)
    }
  )

  it('re-throws auth/popup-closed-by-user without triggering signInWithRedirect', async () => {
    const error = { code: 'auth/popup-closed-by-user' }
    mocks.signInWithPopup.mockRejectedValue(error)

    await expect(signInWithGoogle()).rejects.toEqual(error)
    expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
    expect(hasGoogleRedirectPending()).toBe(false)
  })

  it('delegates getGoogleRedirectResult to Firebase getRedirectResult(auth)', async () => {
    const credential = {
      user: { getIdToken: vi.fn().mockResolvedValue('redirect-token') },
    } as unknown as UserCredential
    mocks.getRedirectResult.mockResolvedValue(credential)

    const result = await getGoogleRedirectResult()

    expect(result).toBe(credential)
    expect(mocks.getRedirectResult).toHaveBeenCalledWith(mocks.auth)
  })
})

describe('LoginForm Google redirect fallback and return flow', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.sessionStorage.clear()
    mocks.auth.currentUser = null
    mocks.auth.authStateReady.mockResolvedValue(undefined)
    mocks.getRedirectResult.mockResolvedValue(null)
    mocks.signInWithRedirect.mockResolvedValue(undefined)
    mocks.signOut.mockResolvedValue(undefined)
    mocks.signInAnonymously.mockResolvedValue({
      uid: 'anon-demo-login',
      idToken: 'demo-token-login',
    })
    mocks.createSessionFromIdToken.mockResolvedValue(undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      })
    )
  })

  it('falls back to signInWithRedirect on auth/cancelled-popup-request without displaying popup-blocked error', async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: 'auth/cancelled-popup-request',
    })

    const user = userEvent.setup()
    render(<LoginForm />)

    await user.click(
      screen.getByRole('button', { name: /continuar con google/i })
    )

    await waitFor(() => {
      expect(mocks.signInWithPopup).toHaveBeenCalledTimes(1)
      expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('alert')).toBeNull()
    })

    const googleButton = screen.getByRole('button', { name: /conectando/i })
    expect(googleButton).toHaveProperty('disabled', true)
  })

  it('shows cancellation error when user closes popup manually (auth/popup-closed-by-user)', async () => {
    mocks.signInWithPopup.mockRejectedValue({
      code: 'auth/popup-closed-by-user',
    })

    const user = userEvent.setup()
    render(<LoginForm />)

    await user.click(
      screen.getByRole('button', { name: /continuar con google/i })
    )

    await waitFor(() => {
      expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toMatch(
        /cancelaste el inicio de sesión/i
      )
    })
  })

  it('keeps buttons disabled while processing redirect return, exchanges token, and navigates to /dashboard', async () => {
    let resolveRedirect!: (value: UserCredential | null) => void
    mocks.getRedirectResult.mockImplementation(
      () =>
        new Promise<UserCredential | null>((resolve) => {
          resolveRedirect = resolve
        })
    )

    setGoogleRedirectPending(true)
    render(<LoginForm />)

    // Immediately in loading state on mount to prevent flicker and double clicks
    const googleButton = screen.getByRole('button', { name: /conectando/i })
    const demoButton = screen.getByRole('button', {
      name: /explorar demo interactiva/i,
    })
    expect(googleButton).toHaveProperty('disabled', true)
    expect(demoButton).toHaveProperty('disabled', true)

    resolveRedirect({
      user: {
        getIdToken: vi.fn().mockResolvedValue('redirect-id-token'),
      },
    } as unknown as UserCredential)

    await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        '/api/auth/session',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ idToken: 'redirect-id-token' }),
        })
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
      expect(mocks.refresh).toHaveBeenCalledTimes(1)
    })

    expect(hasGoogleRedirectPending()).toBe(false)
  })

  it('captures, logs, and displays errors returned by getRedirectResult cleanly', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    mocks.getRedirectResult.mockRejectedValue({
      code: 'auth/network-request-failed',
      message: 'Network failed',
    })

    render(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(
        /error de conexión/i
      )
    })

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[auth/redirect]',
      expect.objectContaining({
        code: 'auth/network-request-failed',
        authDomain: 'aldia.example.com',
      })
    )

    const googleButton = screen.getByRole('button', {
      name: /continuar con google/i,
    })
    expect(googleButton).toHaveProperty('disabled', false)
    consoleErrorSpy.mockRestore()
  })

  it('recovers authenticated user via authStateReady() when redirect is pending and getRedirectResult returns null', async () => {
    mocks.getRedirectResult.mockResolvedValue(null)
    mocks.auth.authStateReady.mockImplementation(async () => {
      mocks.auth.currentUser = {
        isAnonymous: false,
        getIdToken: vi.fn().mockResolvedValue('hydrated-redirect-token'),
      }
    })

    setGoogleRedirectPending(true)
    render(<LoginForm />)

    await waitFor(() => {
      expect(mocks.auth.authStateReady).toHaveBeenCalledTimes(1)
      expect(fetch).toHaveBeenCalledWith(
        '/api/auth/session',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ idToken: 'hydrated-redirect-token' }),
        })
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
    })

    expect(hasGoogleRedirectPending()).toBe(false)
  })

  it('logs diagnostic details when a pending redirect returns no credential', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    mocks.getRedirectResult.mockResolvedValue(null)

    setGoogleRedirectPending(true)
    render(<LoginForm />)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(
        /no se pudo completar el inicio de sesión tras la redirección/i
      )
    })

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[auth/redirect] getRedirectResult returned null',
      expect.objectContaining({
        code: 'auth/missing-redirect-result',
        authDomain: 'aldia.example.com',
      })
    )
    consoleErrorSpy.mockRestore()
  })

  it('includes the real Firebase error.code in development to distinguish unauthorized domain from blocked storage', () => {
    vi.stubEnv('NODE_ENV', 'development')

    expect(getAuthErrorMessage({ code: 'auth/unauthorized-domain' })).toContain(
      '(auth/unauthorized-domain)'
    )
    expect(
      getAuthErrorMessage({ code: 'auth/missing-initial-state' })
    ).toContain('(auth/missing-initial-state)')
    expect(
      getAuthErrorMessage({ code: 'auth/web-storage-unsupported' })
    ).toContain('(auth/web-storage-unsupported)')
  })

  it('keeps Demo Mode (signInAnonymously) working without interference', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    await user.click(
      screen.getByRole('button', { name: /explorar demo interactiva/i })
    )

    await waitFor(() => {
      expect(mocks.signInAnonymously).toHaveBeenCalledTimes(1)
      expect(mocks.createSessionFromIdToken).toHaveBeenCalledWith(
        'demo-token-login'
      )
      expect(mocks.signInWithPopup).not.toHaveBeenCalled()
      expect(mocks.signInWithRedirect).not.toHaveBeenCalled()
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
    })
  })
})
