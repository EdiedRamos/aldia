// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const toastMocks = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: toastMocks,
}))

import { NotificationsSettingsView } from '@/features/notifications/ui/notifications-settings-view'

const SAMPLE_VAPID_PUBLIC_KEY =
  'BMip2rihPPM262gu6SqsPtRd3IbXX5DMW3C75S3-AZFmJT_cdpN3dkUGPCeLD9kZgxAkYsdHJ-xOWP4Qw9_O458'

const SAMPLE_SUBSCRIPTION = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/device-central-1',
  unsubscribe: vi.fn().mockResolvedValue(true),
  toJSON: () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/device-central-1',
    keys: {
      p256dh: 'p256dh-key',
      auth: 'auth-key',
    },
  }),
}

function mockMatchMedia(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(display-mode: standalone)' ? standalone : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function setUserAgent(ua: string, platform = 'MacIntel', maxTouchPoints = 0) {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: ua,
  })
  Object.defineProperty(navigator, 'platform', {
    configurable: true,
    value: platform,
  })
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: maxTouchPoints,
  })
}

function setupSupportedBrowser(
  permission: NotificationPermission = 'default',
  existingSubscription: typeof SAMPLE_SUBSCRIPTION | null = null
) {
  const getSubscription = vi.fn().mockResolvedValue(existingSubscription)
  const subscribe = vi.fn().mockResolvedValue(SAMPLE_SUBSCRIPTION)
  const registration = {
    pushManager: {
      getSubscription,
      subscribe,
    },
  }
  const register = vi.fn().mockResolvedValue(registration)
  const getRegistration = vi
    .fn()
    .mockResolvedValue(existingSubscription ? registration : null)

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      getRegistration,
      ready: Promise.resolve(registration),
    },
  })
  Object.defineProperty(window, 'PushManager', {
    configurable: true,
    value: function PushManager() {},
  })
  Object.defineProperty(window, 'Notification', {
    configurable: true,
    value: {
      permission,
      requestPermission: vi.fn().mockResolvedValue('granted'),
    },
  })

  return { register, getRegistration, subscribe }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('NotificationsSettingsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    SAMPLE_SUBSCRIPTION.unsubscribe.mockResolvedValue(true)
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
    mockMatchMedia(false)
  })

  it('renders scheduled services summary, loans upcoming block, and completes subscribe -> test -> unsubscribe flow', async () => {
    const user = userEvent.setup()
    const { register, subscribe } = setupSupportedBrowser('default', null)

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <NotificationsSettingsView vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />
    )

    // Scheduled services block + 8:00 AM Colombia schedule + Loans coming soon
    expect(screen.getByText(/servicios recurrentes/i)).toBeTruthy()
    expect(screen.getByText(/8:00 AM \(hora Colombia\)/i)).toBeTruthy()
    expect(
      screen.getByText(/recordatorios de cuotas de préstamos/i)
    ).toBeTruthy()
    expect(screen.getByText('Próximamente')).toBeTruthy()

    const servicesLink = screen.getByRole('link', { name: /ver servicios/i })
    expect(servicesLink.getAttribute('href')).toBe('/servicios')

    const enableButton = await screen.findByRole('button', {
      name: /activar notificaciones/i,
    })
    await waitFor(() => {
      expect(enableButton.hasAttribute('disabled')).toBe(false)
    })

    await user.click(enableButton)

    await waitFor(() => {
      expect(register).toHaveBeenCalledWith('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      })
    })
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/activadas en este dispositivo/i)).toBeTruthy()

    const testButton = await screen.findByRole('button', {
      name: /enviar notificación de prueba/i,
    })
    await user.click(testButton)
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/push/test',
        expect.objectContaining({ method: 'POST' })
      )
    })

    const disableButton = screen.getByRole('button', {
      name: /desactivar notificaciones/i,
    })
    await user.click(disableButton)
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/push/subscribe',
        expect.objectContaining({ method: 'DELETE' })
      )
    })
    expect(SAMPLE_SUBSCRIPTION.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('shows blocked status and keeps activation disabled when browser permission is denied', async () => {
    setupSupportedBrowser('denied', null)

    render(
      <NotificationsSettingsView vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />
    )

    expect(
      await screen.findByText(/bloqueadas en ajustes del navegador/i)
    ).toBeTruthy()
    const enableButton = screen.getByRole('button', {
      name: /activar notificaciones/i,
    })
    expect(enableButton.hasAttribute('disabled')).toBe(true)
  })

  it('shows iOS standalone installation instructions on iOS Safari outside PWA mode', () => {
    setUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
      'iPhone',
      5
    )
    mockMatchMedia(false)

    render(
      <NotificationsSettingsView vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />
    )

    expect(
      screen.getByText(/activa las alertas desde tu pantalla de inicio/i)
    ).toBeTruthy()
    expect(screen.getByText(/agregar a inicio/i)).toBeTruthy()
  })

  it('disables Web Push activation in demo mode with informative notice without querying service worker', () => {
    const getRegistration = vi.fn()
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration },
    })

    render(
      <NotificationsSettingsView
        vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY}
        isDemo
      />
    )

    expect(
      screen.getAllByText(/disponible en cuentas autorizadas/i).length
    ).toBeGreaterThan(0)
    const enableButton = screen.getByRole('button', {
      name: /activar notificaciones/i,
    })
    expect(enableButton.hasAttribute('disabled')).toBe(true)
    expect(getRegistration).not.toHaveBeenCalled()
  })
})
