import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  sendDueServicePushReminders: vi.fn(),
}))

vi.mock(
  '@/features/notifications/infrastructure/notifications.container',
  () => ({
    notificationsContainer: {
      sendDueServicePushReminders: mocks.sendDueServicePushReminders,
    },
  })
)

import { GET } from '@/app/api/cron/service-reminders/route'
import { NotificationDomainError } from '@/features/notifications/domain/push-subscription.entity'

describe('GET /api/cron/service-reminders', () => {
  const ORIGINAL_CRON_SECRET = process.env.CRON_SECRET

  beforeEach(() => {
    vi.resetAllMocks()
    process.env.CRON_SECRET = 'super-secret-cron-token'
  })

  afterEach(() => {
    if (ORIGINAL_CRON_SECRET === undefined) {
      delete process.env.CRON_SECRET
    } else {
      process.env.CRON_SECRET = ORIGINAL_CRON_SECRET
    }
  })

  it('returns 401 when Authorization header is missing', async () => {
    const response = await GET(
      new Request('http://localhost:3000/api/cron/service-reminders')
    )

    expect(response.status).toBe(401)
    expect(mocks.sendDueServicePushReminders).not.toHaveBeenCalled()
  })

  it('returns 500 when CRON_SECRET is not configured', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    delete process.env.CRON_SECRET

    const response = await GET(
      new Request('http://localhost:3000/api/cron/service-reminders', {
        headers: {
          authorization: 'Bearer super-secret-cron-token',
        },
      })
    )

    expect(response.status).toBe(500)
    expect(mocks.sendDueServicePushReminders).not.toHaveBeenCalled()
    consoleSpy.mockRestore()
  })

  it('returns 401 when bearer token does not match CRON_SECRET', async () => {
    const response = await GET(
      new Request('http://localhost:3000/api/cron/service-reminders', {
        headers: {
          authorization: 'Bearer wrong-token',
        },
      })
    )

    expect(response.status).toBe(401)
    expect(mocks.sendDueServicePushReminders).not.toHaveBeenCalled()
  })

  it('executes the daily reminder use case and returns 200 JSON summary when authorized', async () => {
    mocks.sendDueServicePushReminders.mockResolvedValue({
      usersProcessed: 3,
      alertsSent: 4,
      expiredCleaned: 1,
      errors: 0,
    })

    const response = await GET(
      new Request('http://localhost:3000/api/cron/service-reminders', {
        headers: {
          authorization: 'Bearer super-secret-cron-token',
        },
      })
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      usersProcessed: 3,
      alertsSent: 4,
      expiredCleaned: 1,
      errors: 0,
    })
    expect(mocks.sendDueServicePushReminders).toHaveBeenCalledTimes(1)
  })

  it('returns 503 when VAPID push configuration is missing', async () => {
    mocks.sendDueServicePushReminders.mockRejectedValue(
      new NotificationDomainError(
        'PUSH_NOT_CONFIGURED',
        'Missing VAPID keys',
        'El servicio de notificaciones push no está configurado en el servidor.'
      )
    )

    const response = await GET(
      new Request('http://localhost:3000/api/cron/service-reminders', {
        headers: {
          authorization: 'Bearer super-secret-cron-token',
        },
      })
    )

    expect(response.status).toBe(503)
  })
})
