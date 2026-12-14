import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

const webPushMocks = vi.hoisted(() => ({
  sendNotification: vi.fn(),
}))

vi.mock('web-push', () => ({
  sendNotification: webPushMocks.sendNotification,
}))

import { hashPushEndpoint } from '@/features/notifications/application/hash-endpoint'
import { sendTestPushUseCase } from '@/features/notifications/application/send-test-push.use-case'
import { subscribePushUseCase } from '@/features/notifications/application/subscribe-push.use-case'
import { unsubscribePushUseCase } from '@/features/notifications/application/unsubscribe-push.use-case'
import {
  NotificationDomainError,
  type PushSubscriptionRecord,
} from '@/features/notifications/domain/push-subscription.entity'
import type {
  PushSubscriptionRepository,
  WebPushGateway,
} from '@/features/notifications/domain/push-subscription.ports'
import { NodeWebPushAdapter } from '@/features/notifications/infrastructure/node-web-push.adapter'

function createInMemoryRepo(
  initial: PushSubscriptionRecord[] = []
): PushSubscriptionRepository & {
  records: Map<string, PushSubscriptionRecord>
} {
  const records = new Map<string, PushSubscriptionRecord>(
    initial.map((r) => [r.id, r])
  )

  return {
    records,
    async save(record) {
      records.set(record.id, record)
    },
    async deleteById(id) {
      records.delete(id)
    },
    async listByUserId(userId) {
      return [...records.values()].filter((r) => r.userId === userId)
    },
    async listAll() {
      return [...records.values()]
    },
  }
}

const SAMPLE_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/sample-device-1'
const SAMPLE_KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ',
  auth: 'tBHItJI5svbpez7KI4CCXg',
}

describe('features/notifications/application', () => {
  it('hashes push endpoints deterministically into a Firestore-safe hex id', () => {
    const idA = hashPushEndpoint(SAMPLE_ENDPOINT)
    const idB = hashPushEndpoint(`  ${SAMPLE_ENDPOINT}  `)

    expect(idA).toBe(idB)
    expect(idA).toMatch(/^[a-f0-9]{64}$/)
  })

  it('saves a new push subscription and preserves createdAt on updates', async () => {
    const repo = createInMemoryRepo()
    const t1 = new Date('2026-12-01T10:00:00.000Z')
    const t2 = new Date('2026-12-02T12:00:00.000Z')

    const first = await subscribePushUseCase(
      {
        userId: 'user-1',
        endpoint: SAMPLE_ENDPOINT,
        keys: SAMPLE_KEYS,
        userAgent: 'Safari/17',
      },
      { pushSubscriptionRepository: repo, now: () => t1 }
    )

    expect(first.id).toBe(hashPushEndpoint(SAMPLE_ENDPOINT, 'user-1'))
    expect(first.createdAt).toBe(t1.toISOString())
    expect(first.updatedAt).toBe(t1.toISOString())
    expect(first.userAgent).toBe('Safari/17')

    const updated = await subscribePushUseCase(
      {
        userId: 'user-1',
        endpoint: SAMPLE_ENDPOINT,
        keys: { ...SAMPLE_KEYS, auth: 'rotatedAuthSecret' },
      },
      { pushSubscriptionRepository: repo, now: () => t2 }
    )

    expect(updated.id).toBe(first.id)
    expect(updated.createdAt).toBe(t1.toISOString())
    expect(updated.updatedAt).toBe(t2.toISOString())
    expect(updated.keys.auth).toBe('rotatedAuthSecret')
  })

  it('rejects non-HTTPS endpoints or missing keys', async () => {
    const repo = createInMemoryRepo()

    await expect(
      subscribePushUseCase(
        {
          userId: 'user-1',
          endpoint: 'http://insecure.example.com/push',
          keys: SAMPLE_KEYS,
        },
        { pushSubscriptionRepository: repo }
      )
    ).rejects.toBeInstanceOf(ZodError)

    await expect(
      subscribePushUseCase(
        {
          userId: 'user-1',
          endpoint: SAMPLE_ENDPOINT,
          keys: { p256dh: '', auth: 'abc' },
        },
        { pushSubscriptionRepository: repo }
      )
    ).rejects.toBeInstanceOf(ZodError)

    for (const ssrfEndpoint of [
      'https://localhost/push',
      'https://127.0.0.1/push',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/push',
      'https://internal.local/push',
      'https://user:pass@fcm.googleapis.com/fcm/send/abc',
    ]) {
      await expect(
        subscribePushUseCase(
          {
            userId: 'user-1',
            endpoint: ssrfEndpoint,
            keys: SAMPLE_KEYS,
          },
          { pushSubscriptionRepository: repo }
        )
      ).rejects.toBeInstanceOf(ZodError)
    }
  })

  it('prevents IDOR cross-user subscription overwrite when two users register the same endpoint', async () => {
    const repo = createInMemoryRepo()

    const user1Sub = await subscribePushUseCase(
      {
        userId: 'user-1',
        endpoint: SAMPLE_ENDPOINT,
        keys: SAMPLE_KEYS,
      },
      { pushSubscriptionRepository: repo }
    )

    const user2Sub = await subscribePushUseCase(
      {
        userId: 'user-2',
        endpoint: SAMPLE_ENDPOINT,
        keys: { ...SAMPLE_KEYS, auth: 'user2-auth' },
      },
      { pushSubscriptionRepository: repo }
    )

    expect(user1Sub.id).not.toBe(user2Sub.id)
    expect(repo.records.get(user1Sub.id)?.userId).toBe('user-1')
    expect(repo.records.get(user2Sub.id)?.userId).toBe('user-2')
  })

  it('deletes only subscriptions owned by the requesting user', async () => {
    const id = hashPushEndpoint(SAMPLE_ENDPOINT)
    const repo = createInMemoryRepo([
      {
        id,
        userId: 'user-1',
        endpoint: SAMPLE_ENDPOINT,
        keys: SAMPLE_KEYS,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ])

    const otherAttempt = await unsubscribePushUseCase(
      { userId: 'user-2', endpoint: SAMPLE_ENDPOINT },
      { pushSubscriptionRepository: repo }
    )
    expect(otherAttempt).toEqual({ deleted: false })
    expect(repo.records.has(id)).toBe(true)

    const ownerAttempt = await unsubscribePushUseCase(
      { userId: 'user-1', endpoint: SAMPLE_ENDPOINT },
      { pushSubscriptionRepository: repo }
    )
    expect(ownerAttempt).toEqual({ deleted: true })
    expect(repo.records.has(id)).toBe(false)
  })

  it('sends test notifications and purges expired subscriptions automatically', async () => {
    const activeId = hashPushEndpoint(SAMPLE_ENDPOINT)
    const staleEndpoint = 'https://fcm.googleapis.com/fcm/send/stale-device'
    const staleId = hashPushEndpoint(staleEndpoint)

    const repo = createInMemoryRepo([
      {
        id: activeId,
        userId: 'user-1',
        endpoint: SAMPLE_ENDPOINT,
        keys: SAMPLE_KEYS,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: staleId,
        userId: 'user-1',
        endpoint: staleEndpoint,
        keys: SAMPLE_KEYS,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ])

    const gateway: WebPushGateway = {
      sendNotification: vi.fn(async (sub) => {
        if (sub.endpoint === staleEndpoint) {
          return { ok: false, expired: true }
        }
        return { ok: true }
      }),
    }

    const result = await sendTestPushUseCase(
      { userId: 'user-1' },
      { pushSubscriptionRepository: repo, webPushGateway: gateway }
    )

    expect(result).toEqual({ sent: 1, failed: 0, expired: 1 })
    expect(repo.records.has(activeId)).toBe(true)
    expect(repo.records.has(staleId)).toBe(false)
  })

  it('throws SUBSCRIPTION_NOT_FOUND when no active subscription matches', async () => {
    const repo = createInMemoryRepo()
    const gateway: WebPushGateway = {
      sendNotification: vi.fn(),
    }

    await expect(
      sendTestPushUseCase(
        { userId: 'user-1', endpoint: SAMPLE_ENDPOINT },
        { pushSubscriptionRepository: repo, webPushGateway: gateway }
      )
    ).rejects.toMatchObject({
      code: 'SUBSCRIPTION_NOT_FOUND',
    })
  })
})

describe('NodeWebPushAdapter', () => {
  const ORIGINAL_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const ORIGINAL_PRIVATE = process.env.VAPID_PRIVATE_KEY
  const ORIGINAL_SUBJECT = process.env.VAPID_SUBJECT

  beforeEach(() => {
    vi.resetAllMocks()
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'test-public-key'
    process.env.VAPID_PRIVATE_KEY = 'test-private-key'
    process.env.VAPID_SUBJECT = 'mailto:admin@aldia.app'
  })

  afterEach(() => {
    if (ORIGINAL_PUBLIC === undefined) {
      delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    } else {
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = ORIGINAL_PUBLIC
    }

    if (ORIGINAL_PRIVATE === undefined) {
      delete process.env.VAPID_PRIVATE_KEY
    } else {
      process.env.VAPID_PRIVATE_KEY = ORIGINAL_PRIVATE
    }

    if (ORIGINAL_SUBJECT === undefined) {
      delete process.env.VAPID_SUBJECT
    } else {
      process.env.VAPID_SUBJECT = ORIGINAL_SUBJECT
    }
  })

  it('sends notification with VAPID details and returns ok: true', async () => {
    webPushMocks.sendNotification.mockResolvedValue({ statusCode: 201 })
    const adapter = new NodeWebPushAdapter()

    const payload = {
      title: 'Test',
      body: 'Hello',
      url: '/servicios',
      tag: 'test-tag',
    }

    const result = await adapter.sendNotification(
      { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
      payload
    )

    expect(result).toEqual({ ok: true })
    expect(webPushMocks.sendNotification).toHaveBeenCalledWith(
      { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
      JSON.stringify(payload),
      {
        vapidDetails: {
          subject: 'mailto:admin@aldia.app',
          publicKey: 'test-public-key',
          privateKey: 'test-private-key',
        },
      }
    )
  })

  it.each([404, 410])(
    'marks subscription as expired when push service responds with %i',
    async (statusCode) => {
      webPushMocks.sendNotification.mockRejectedValue({ statusCode })
      const adapter = new NodeWebPushAdapter()

      const result = await adapter.sendNotification(
        { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
        { title: 'T', body: 'B', url: '/servicios', tag: 'tag' }
      )

      expect(result).toEqual({ ok: false, expired: true })
    }
  )

  it('returns ok: false without expired flag on transient push errors', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    webPushMocks.sendNotification.mockRejectedValue(
      Object.assign(new Error('Service unavailable'), { statusCode: 503 })
    )
    const adapter = new NodeWebPushAdapter()

    const result = await adapter.sendNotification(
      { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
      { title: 'T', body: 'B', url: '/servicios', tag: 'tag' }
    )

    expect(result).toEqual({ ok: false })
    consoleSpy.mockRestore()
  })

  it('throws PUSH_NOT_CONFIGURED when VAPID env variables are missing', async () => {
    delete process.env.VAPID_PRIVATE_KEY
    const adapter = new NodeWebPushAdapter()

    await expect(
      adapter.sendNotification(
        { endpoint: SAMPLE_ENDPOINT, keys: SAMPLE_KEYS },
        { title: 'T', body: 'B', url: '/servicios', tag: 'tag' }
      )
    ).rejects.toBeInstanceOf(NotificationDomainError)
  })
})
