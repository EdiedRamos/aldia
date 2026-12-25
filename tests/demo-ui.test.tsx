// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  purgeCurrentDemoDataAction: vi.fn(),
  completeDemoLogoutAction: vi.fn(),
  deleteCurrentUserStorageFiles: vi.fn(),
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
  auth: {},
  googleProvider: {},
}))

vi.mock('@/features/demo/presentation/actions/demo.actions', () => ({
  purgeCurrentDemoDataAction: mocks.purgeCurrentDemoDataAction,
  completeDemoLogoutAction: mocks.completeDemoLogoutAction,
}))

vi.mock(
  '@/features/demo/infrastructure/firebase-client-demo-storage.cleanup',
  () => ({
    firebaseClientDemoStorageCleanup: {
      deleteCurrentUserStorageFiles: mocks.deleteCurrentUserStorageFiles,
    },
  })
)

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

import { LoginForm } from '@/features/auth/ui/login-form'
import { DemoBanner } from '@/shared/ui/demo-banner'

afterEach(() => {
  cleanup()
})

describe('Demo UI components', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    window.sessionStorage.clear()
    mocks.getRedirectResult.mockResolvedValue(null)
    mocks.purgeCurrentDemoDataAction.mockResolvedValue({
      ok: true,
      deletedDocuments: 16,
      storageFilesCleaned: 0,
    })
    mocks.deleteCurrentUserStorageFiles.mockResolvedValue({ deletedFiles: 2 })
    mocks.completeDemoLogoutAction.mockResolvedValue(undefined)
    mocks.signInAnonymously.mockResolvedValue({
      uid: 'anon-demo-1',
      idToken: 'demo-id-token',
    })
    mocks.deleteCurrentAnonymousUser.mockResolvedValue({ deleted: true })
    mocks.signOutClient.mockResolvedValue(undefined)
    mocks.createSessionFromIdToken.mockResolvedValue(undefined)
  })

  it('DemoBanner cleans storage files, purges demo data, deletes anonymous auth user, and completes logout on "Salir de la demo"', async () => {
    const user = userEvent.setup()
    const callOrder: string[] = []
    mocks.deleteCurrentUserStorageFiles.mockImplementation(async () => {
      callOrder.push('cleanupStorage')
      return { deletedFiles: 2 }
    })
    mocks.purgeCurrentDemoDataAction.mockImplementation(async () => {
      callOrder.push('purge')
      return { ok: true, deletedDocuments: 16, storageFilesCleaned: 0 }
    })
    mocks.deleteCurrentAnonymousUser.mockImplementation(async () => {
      callOrder.push('deleteAuth')
      return { deleted: true }
    })
    mocks.completeDemoLogoutAction.mockImplementation(async () => {
      callOrder.push('completeLogout')
    })

    render(<DemoBanner />)

    expect(screen.getByText(/modo demo/i)).toBeTruthy()
    expect(
      screen.getByText(
        /estás explorando un entorno de prueba con datos ficticios/i
      )
    ).toBeTruthy()

    const exitButton = screen.getByRole('button', { name: /salir de la demo/i })
    await user.click(exitButton)

    await waitFor(() => {
      expect(mocks.completeDemoLogoutAction).toHaveBeenCalledTimes(1)
    })
    expect(callOrder).toEqual([
      'cleanupStorage',
      'purge',
      'deleteAuth',
      'completeLogout',
    ])
  })

  it('LoginForm renders "Explorar demo interactiva" CTA and starts a demo session', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    expect(screen.getByText(/incluye datos de ejemplo en cop/i)).toBeTruthy()

    const demoButton = screen.getByRole('button', {
      name: /explorar demo interactiva/i,
    })
    await user.click(demoButton)

    await waitFor(() => {
      expect(mocks.signInAnonymously).toHaveBeenCalledTimes(1)
      expect(mocks.createSessionFromIdToken).toHaveBeenCalledWith(
        'demo-id-token'
      )
      expect(mocks.push).toHaveBeenCalledWith('/dashboard')
      expect(mocks.refresh).toHaveBeenCalledTimes(1)
    })
  })
})
