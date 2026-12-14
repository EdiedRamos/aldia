// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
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

import { PushNotificationToggle } from '@/features/notifications/ui/push-notification-toggle'

const SAMPLE_VAPID_PUBLIC_KEY =
  'BMip2rihPPM262gu6SqsPtRd3IbXX5DMW3C75S3-AZFmJT_cdpN3dkUGPCeLD9kZgxAkYsdHJ-xOWP4Qw9_O458'

const SAMPLE_SUBSCRIPTION = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/device-abc',
  unsubscribe: vi.fn().mockResolvedValue(true),
  toJSON: () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/device-abc',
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

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('PushNotificationToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    SAMPLE_SUBSCRIPTION.unsubscribe.mockResolvedValue(true)
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')
    mockMatchMedia(false)
  })

  it('renders nothing during SSR to stay hydration-safe', () => {
    const html = renderToString(
      <PushNotificationToggle vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />
    )

    expect(html).toBe('')
  })

  it('shows iOS home-screen guidance when on iOS outside standalone mode', () => {
    setUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
      'iPhone',
      5
    )
    mockMatchMedia(false)

    render(<PushNotificationToggle vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />)

    expect(
      screen.getByText(/activa las alertas desde tu pantalla de inicio/i)
    ).toBeTruthy()
    expect(screen.getByText(/agregar a inicio/i)).toBeTruthy()
  })

  it('shows unsupported notice when browser lacks PushManager', () => {
    const originalPushManager = (window as unknown as Record<string, unknown>)
      .PushManager
    delete (window as unknown as Record<string, unknown>).PushManager

    render(<PushNotificationToggle vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />)

    expect(
      screen.getByText(/no es compatible con notificaciones push nativas/i)
    ).toBeTruthy()

    if (originalPushManager !== undefined) {
      Object.defineProperty(window, 'PushManager', {
        configurable: true,
        value: originalPushManager,
      })
    }
  })

  it('subscribes, sends a test alert, and unsubscribes on supported browsers', async () => {
    const user = userEvent.setup()

    const getSubscription = vi.fn().mockResolvedValue(null)
    const subscribe = vi.fn().mockResolvedValue(SAMPLE_SUBSCRIPTION)
    const registration = {
      pushManager: {
        getSubscription,
        subscribe,
      },
    }

    const register = vi.fn().mockResolvedValue(registration)
    const getRegistration = vi.fn().mockResolvedValue(null)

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
        permission: 'default',
        requestPermission: vi.fn().mockResolvedValue('granted'),
      },
    })

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(<PushNotificationToggle vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} />)

    const enableButton = await screen.findByRole('button', {
      name: /activar alertas/i,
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

    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array),
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/push/subscribe',
      expect.objectContaining({
        method: 'POST',
      })
    )

    const testButton = await screen.findByRole('button', {
      name: /probar alerta/i,
    })
    await user.click(testButton)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/push/test',
        expect.objectContaining({
          method: 'POST',
        })
      )
    })

    const disableButton = screen.getByRole('button', { name: /desactivar/i })
    await user.click(disableButton)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/push/subscribe',
        expect.objectContaining({
          method: 'DELETE',
        })
      )
    })

    expect(SAMPLE_SUBSCRIPTION.unsubscribe).toHaveBeenCalled()
    expect(
      await screen.findByRole('button', { name: /activar alertas/i })
    ).toBeTruthy()
  })

  it('blocks Web Push subscription in demo mode with an informative tooltip', async () => {
    const user = userEvent.setup()
    const getRegistration = vi.fn()
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration },
    })

    render(
      <PushNotificationToggle vapidPublicKey={SAMPLE_VAPID_PUBLIC_KEY} isDemo />
    )

    const enableButton = screen.getByRole('button', {
      name: /activar alertas/i,
    })
    expect(enableButton.hasAttribute('disabled')).toBe(true)
    expect(getRegistration).not.toHaveBeenCalled()

    const trigger = screen.getByLabelText(/disponible en cuentas autorizadas/i)
    await user.hover(trigger)
    expect(
      await screen.findByText('Disponible en cuentas autorizadas')
    ).toBeTruthy()
  })
})
