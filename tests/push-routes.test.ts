import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  subscribePush: vi.fn(),
  unsubscribePush: vi.fn(),
  sendTestPush: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({
  getCurrentUser: mocks.getCurrentUser,
}))

vi.mock(
  '@/features/notifications/infrastructure/notifications.container',
  () => ({
    notificationsContainer: {
      subscribePush: mocks.subscribePush,
      unsubscribePush: mocks.unsubscribePush,
      sendTestPush: mocks.sendTestPush,
    },
  })
)

import {
  DELETE as deleteSubscribe,
  POST as postSubscribe,
} from '@/app/api/push/subscribe/route'
import { POST as postTest } from '@/app/api/push/test/route'
import { NotificationDomainError } from '@/features/notifications/domain/push-subscription.entity'

const SAMPLE_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/test-device'
const SAMPLE_KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ',
  auth: 'tBHItJI5svbpez7KI4CCXg',
}

function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
) {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

describe('/api/push/* routes', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe('POST /api/push/subscribe', () => {
    it('returns 401 when unauthenticated', async () => {
      mocks.getCurrentUser.mockResolvedValue(null)

      const response = await postSubscribe(
        jsonRequest('http://localhost:3000/api/push/subscribe', 'POST', {
          endpoint: SAMPLE_ENDPOINT,
          keys: SAMPLE_KEYS,
        })
      )

      expect(response.status).toBe(401)
      expect(mocks.subscribePush).not.toHaveBeenCalled()
    })

    it('returns 403 when user is in demo mode', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'anon-1',
        email: 'demo@aldia.app',
        isDemo: true,
      })

      const response = await postSubscribe(
        jsonRequest('http://localhost:3000/api/push/subscribe', 'POST', {
          endpoint: SAMPLE_ENDPOINT,
          keys: SAMPLE_KEYS,
        })
      )

      expect(response.status).toBe(403)
      expect(mocks.subscribePush).not.toHaveBeenCalled()
    })

    it('persists subscription for authenticated user and returns 200', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.subscribePush.mockResolvedValue({ id: 'hashed-id' })

      const response = await postSubscribe(
        jsonRequest(
          'http://localhost:3000/api/push/subscribe',
          'POST',
          { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
          { 'user-agent': 'iPhone Safari' }
        )
      )
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual({ ok: true, id: 'hashed-id' })
      expect(mocks.subscribePush).toHaveBeenCalledWith({
        userId: 'u1',
        endpoint: SAMPLE_ENDPOINT,
        keys: SAMPLE_KEYS,
        userAgent: 'iPhone Safari',
      })
    })
  })

  describe('DELETE /api/push/subscribe', () => {
    it('returns 401 when unauthenticated', async () => {
      mocks.getCurrentUser.mockResolvedValue(null)

      const response = await deleteSubscribe(
        jsonRequest('http://localhost:3000/api/push/subscribe', 'DELETE', {
          endpoint: SAMPLE_ENDPOINT,
        })
      )

      expect(response.status).toBe(401)
    })

    it('returns 403 when demo user attempts to unsubscribe', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'anon-1',
        email: 'demo@aldia.app',
        isDemo: true,
      })

      const response = await deleteSubscribe(
        jsonRequest('http://localhost:3000/api/push/subscribe', 'DELETE', {
          endpoint: SAMPLE_ENDPOINT,
        })
      )

      expect(response.status).toBe(403)
      expect(mocks.unsubscribePush).not.toHaveBeenCalled()
    })

    it('deletes subscription for authenticated user', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.unsubscribePush.mockResolvedValue({ deleted: true })

      const response = await deleteSubscribe(
        jsonRequest('http://localhost:3000/api/push/subscribe', 'DELETE', {
          endpoint: SAMPLE_ENDPOINT,
        })
      )
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual({ ok: true, deleted: true })
      expect(mocks.unsubscribePush).toHaveBeenCalledWith({
        userId: 'u1',
        endpoint: SAMPLE_ENDPOINT,
      })
    })
  })

  describe('POST /api/push/test', () => {
    it('returns 401 when unauthenticated', async () => {
      mocks.getCurrentUser.mockResolvedValue(null)

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {})
      )

      expect(response.status).toBe(401)
    })

    it('returns 403 when demo user attempts to send a test push', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'anon-1',
        email: 'demo@aldia.app',
        isDemo: true,
      })

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {})
      )

      expect(response.status).toBe(403)
      expect(mocks.sendTestPush).not.toHaveBeenCalled()
    })

    it('returns 200 when a test notification is sent', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.sendTestPush.mockResolvedValue({ sent: 1, failed: 0, expired: 0 })

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {
          endpoint: SAMPLE_ENDPOINT,
        })
      )
      const data = await response.json()

      expect(response.status).toBe(200)
      expect(data).toEqual({ ok: true, sent: 1, failed: 0, expired: 0 })
    })

    it('returns 410 when subscription expired', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.sendTestPush.mockResolvedValue({ sent: 0, failed: 0, expired: 1 })

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {
          endpoint: SAMPLE_ENDPOINT,
        })
      )

      expect(response.status).toBe(410)
    })

    it('returns 404 when no subscription exists', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.sendTestPush.mockRejectedValue(
        new NotificationDomainError(
          'SUBSCRIPTION_NOT_FOUND',
          'Missing',
          'No hay ninguna suscripción push activa para este dispositivo.'
        )
      )

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {})
      )

      expect(response.status).toBe(404)
    })

    it('returns 503 when VAPID is not configured', async () => {
      mocks.getCurrentUser.mockResolvedValue({
        uid: 'u1',
        email: 'user@example.com',
      })
      mocks.sendTestPush.mockRejectedValue(
        new NotificationDomainError(
          'PUSH_NOT_CONFIGURED',
          'Missing VAPID',
          'El servicio de notificaciones push no está configurado en el servidor.'
        )
      )

      const response = await postTest(
        jsonRequest('http://localhost:3000/api/push/test', 'POST', {})
      )

      expect(response.status).toBe(503)
    })
  })
})
