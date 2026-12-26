// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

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
  setTheme: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    refresh: mocks.refresh,
  }),
}))

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: 'system',
    setTheme: mocks.setTheme,
  }),
}))

vi.mock('firebase/auth', () => ({
  getRedirectResult: mocks.getRedirectResult,
  signInWithPopup: mocks.signInWithPopup,
  signInWithRedirect: mocks.signInWithRedirect,
  signOut: mocks.signOut,
}))

vi.mock('@/lib/firebase', () => ({
  auth: {},
  googleProvider: {},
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

import { LandingPageView } from '@/features/landing/ui/landing-page-view'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LandingPageView', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.sessionStorage.clear()
    mocks.getRedirectResult.mockResolvedValue(null)
    mocks.signInAnonymously.mockResolvedValue({
      uid: 'anon-demo-landing',
      idToken: 'landing-demo-token',
    })
    mocks.createSessionFromIdToken.mockResolvedValue(undefined)
    mocks.signInWithPopup.mockResolvedValue({
      user: {
        getIdToken: vi.fn().mockResolvedValue('google-id-token'),
      },
    })
    mocks.signInWithRedirect.mockResolvedValue(undefined)
    mocks.signOut.mockResolvedValue(undefined)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      })
    )
  })

  it('renders hero, 4 core feature cards, isolated demo section, stack badges, and portfolio links', () => {
    render(<LandingPageView />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /tus préstamos, intereses y servicios siempre al día/i,
      })
    ).toBeTruthy()

    expect(screen.getByText(/gestión de préstamos/i)).toBeTruthy()
    expect(screen.getByText(/servicios y radar de 7 días/i)).toBeTruthy()
    expect(screen.getByText(/estado de cuenta para whatsapp/i)).toBeTruthy()
    expect(screen.getByText(/recordatorios web push nativos/i)).toBeTruthy()

    expect(screen.getByText(/^Entorno Demo Aislado$/)).toBeTruthy()
    expect(screen.getByText(/^Stack y Arquitectura$/)).toBeTruthy()
    expect(screen.getByText(/^Clean Architecture$/)).toBeTruthy()
    expect(screen.getByText(/^Next\.js 16$/)).toBeTruthy()

    expect(screen.getByRole('link', { name: /código en github/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /explorar adrs/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /acceder/i })).toBeTruthy()
  })

  it('starts the isolated interactive demo and redirects to /dashboard on primary CTA click', async () => {
    const user = userEvent.setup()
    render(<LandingPageView />)

    await user.click(
      screen.getByRole('button', { name: /explorar demo interactiva/i })
    )

    await waitFor(() => {
      expect(mocks.signInAnonymously).toHaveBeenCalledTimes(1)
      expect(mocks.createSessionFromIdToken).toHaveBeenCalledWith(
        'landing-demo-token'
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
      expect(mocks.refresh).toHaveBeenCalledTimes(1)
    })
  })

  it('authenticates with Google and redirects to /dashboard on secondary CTA click', async () => {
    const user = userEvent.setup()
    render(<LandingPageView />)

    await user.click(screen.getByRole('button', { name: /^iniciar sesión$/i }))

    await waitFor(() => {
      expect(mocks.signInWithPopup).toHaveBeenCalledTimes(1)
      expect(fetch).toHaveBeenCalledWith(
        '/api/auth/session',
        expect.objectContaining({
          method: 'POST',
        })
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
      expect(mocks.refresh).toHaveBeenCalledTimes(1)
    })
  })

  it('shows an accessible error alert when Google account is not allowlisted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ error: 'Forbidden' }),
      })
    )

    const user = userEvent.setup()
    render(<LandingPageView />)

    await user.click(screen.getByRole('button', { name: /^iniciar sesión$/i }))

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(
        /tu correo no está autorizado/i
      )
      expect(mocks.signOut).toHaveBeenCalledTimes(1)
      expect(mocks.push).not.toHaveBeenCalled()
    })
  })

  it('automatically falls back to signInWithRedirect when signInWithPopup throws auth/popup-blocked', async () => {
    mocks.signInWithPopup.mockRejectedValue({ code: 'auth/popup-blocked' })

    const user = userEvent.setup()
    render(<LandingPageView />)

    await user.click(screen.getByRole('button', { name: /^iniciar sesión$/i }))

    await waitFor(() => {
      expect(mocks.signInWithPopup).toHaveBeenCalledTimes(1)
      expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  it('completes Google sign-in from getRedirectResult on mount', async () => {
    mocks.getRedirectResult.mockResolvedValue({
      user: {
        getIdToken: vi.fn().mockResolvedValue('redirect-google-token'),
      },
    })

    render(<LandingPageView />)

    await waitFor(() => {
      expect(mocks.getRedirectResult).toHaveBeenCalledTimes(1)
      expect(fetch).toHaveBeenCalledWith(
        '/api/auth/session',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ idToken: 'redirect-google-token' }),
        })
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
      expect(mocks.refresh).toHaveBeenCalledTimes(1)
    })
  })
})
