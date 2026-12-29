import { describe, expect, it, vi } from 'vitest'

import {
  SendDueServicePushRemindersUseCase,
  sendDueServicePushRemindersUseCase,
  SERVICE_REMINDER_URL,
} from '@/features/notifications/application/send-due-service-push-reminders.use-case'
import type { ServiceWebPushNotificationLog } from '@/features/notifications/domain/notification-log.entity'
import type { NotificationLogRepository } from '@/features/notifications/domain/notification-log.ports'
import type { PushSubscriptionRecord } from '@/features/notifications/domain/push-subscription.entity'
import type {
  PushSubscriptionRepository,
  WebPushGateway,
} from '@/features/notifications/domain/push-subscription.ports'
import type {
  Service,
  ServicePayment,
} from '@/features/services/domain/service.entity'
import type { IServiceRepository } from '@/features/services/domain/service.repository'

function createInMemoryPushRepo(
  initial: PushSubscriptionRecord[] = []
): PushSubscriptionRepository & {
  records: Map<string, PushSubscriptionRecord>
} {
  const records = new Map(initial.map((item) => [item.id, item]))

  return {
    records,
    async save(record) {
      records.set(record.id, record)
    },
    async deleteById(id) {
      records.delete(id)
    },
    async listByUserId(userId) {
      return [...records.values()].filter((item) => item.userId === userId)
    },
    async listAll() {
      return [...records.values()]
    },
  }
}

function createInMemoryLogRepo(
  initial: ServiceWebPushNotificationLog[] = []
): NotificationLogRepository & {
  records: Map<string, ServiceWebPushNotificationLog>
} {
  const records = new Map(initial.map((item) => [item.id, item]))

  return {
    records,
    async existsById(id) {
      return records.has(id)
    },
    async save(record) {
      records.set(record.id, record)
    },
  }
}

function createStubServiceRepo(
  servicesByUser: Record<string, Service[]>,
  paymentsByUser: Record<string, ServicePayment[]> = {}
): IServiceRepository {
  return {
    findByUserId: vi.fn(async (userId) => servicesByUser[userId] ?? []),
    findActiveByUserId: vi.fn(async (userId) =>
      (servicesByUser[userId] ?? []).filter(
        (service) => service.status === 'ACTIVE'
      )
    ),
    findPaymentsByUserId: vi.fn(async (userId) => paymentsByUser[userId] ?? []),
    findPaymentsByServiceId: vi.fn(async (userId, serviceId) =>
      (paymentsByUser[userId] ?? []).filter(
        (payment) => payment.serviceId === serviceId
      )
    ),
    async findById() {
      return null
    },
    async create() {
      throw new Error('Not implemented')
    },
    async update() {
      throw new Error('Not implemented')
    },
    async savePayments() {
      throw new Error('Not implemented')
    },
    async voidPayment() {
      throw new Error('Not implemented')
    },
  }
}

function makeSubscription(
  id: string,
  userId: string,
  endpoint: string
): PushSubscriptionRecord {
  return {
    id,
    userId,
    endpoint,
    keys: {
      p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ',
      auth: 'tBHItJI5svbpez7KI4CCXg',
    },
    createdAt: '2026-04-01T10:00:00.000Z',
    updatedAt: '2026-04-01T10:00:00.000Z',
  }
}

function makeService(overrides: Partial<Service> = {}): Service {
  return {
    id: 'svc-1',
    userId: 'user-1',
    name: 'Internet',
    billingDay: 15,
    startPeriod: '2026-01',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('SendDueServicePushRemindersUseCase', () => {
  // 2026-04-15 08:00 America/Bogota (13:00 UTC)
  const CRON_NOW = new Date('2026-04-15T13:00:00.000Z')

  it('sends reminders to all user devices and guarantees idempotency across re-runs', async () => {
    const pushRepo = createInMemoryPushRepo([
      makeSubscription(
        'sub-phone',
        'user-1',
        'https://push.example.com/user-1/phone'
      ),
      makeSubscription(
        'sub-laptop',
        'user-1',
        'https://push.example.com/user-1/laptop'
      ),
    ])
    const logRepo = createInMemoryLogRepo()
    const serviceRepo = createStubServiceRepo(
      {
        'user-1': [
          makeService({ id: 'svc-due', name: 'Internet', billingDay: 15 }),
          makeService({ id: 'svc-paid', name: 'Agua', billingDay: 15 }),
          makeService({
            id: 'svc-archived',
            name: 'Cable',
            billingDay: 15,
            status: 'ARCHIVED',
          }),
        ],
      },
      {
        'user-1': [
          {
            id: 'svc-paid_2026-04',
            userId: 'user-1',
            serviceId: 'svc-paid',
            period: '2026-04',
            paidAt: '2026-04-10T12:00:00.000Z',
            receiptUrl: 'https://example.com/receipt.webp',
            receiptType: 'IMAGE',
            receiptPath: 'receipts/user-1/svc-paid/2026-04.webp',
            status: 'ACTIVE',
          },
        ],
      }
    )

    const sendNotification = vi.fn().mockResolvedValue({ ok: true })
    const webPushGateway: WebPushGateway = { sendNotification }
    const listByUserIdSpy = vi.spyOn(pushRepo, 'listByUserId')

    const useCase = new SendDueServicePushRemindersUseCase({
      pushSubscriptionRepository: pushRepo,
      notificationLogRepository: logRepo,
      serviceRepository: serviceRepo,
      webPushGateway,
      now: () => CRON_NOW,
    })

    // First run sends to both devices and saves deterministic idempotency record
    const firstSummary = await useCase.execute()

    expect(firstSummary).toEqual({
      usersProcessed: 1,
      alertsSent: 1,
      expiredCleaned: 0,
      errors: 0,
    })
    expect(listByUserIdSpy).not.toHaveBeenCalled()
    expect(serviceRepo.findActiveByUserId).toHaveBeenCalledWith('user-1')
    expect(serviceRepo.findByUserId).not.toHaveBeenCalled()
    expect(sendNotification).toHaveBeenCalledTimes(2)
    expect(sendNotification).toHaveBeenCalledWith(
      {
        endpoint: 'https://push.example.com/user-1/phone',
        keys: expect.objectContaining({ p256dh: expect.any(String) }),
      },
      {
        title: 'Servicio vence hoy',
        body: 'Hoy vence tu servicio Internet.',
        url: SERVICE_REMINDER_URL,
        tag: 'service-svc-due',
      }
    )

    const expectedLogId = 'user-1_SERVICE_WEB_PUSH_svc-due_2026-04_DUE_TODAY'
    expect(logRepo.records.get(expectedLogId)).toEqual({
      id: expectedLogId,
      userId: 'user-1',
      channel: 'WEB_PUSH',
      targetType: 'SERVICE_WEB_PUSH',
      serviceId: 'svc-due',
      period: '2026-04',
      triggerType: 'DUE_TODAY',
      status: 'SENT',
      deliveredCount: 2,
      sentAt: CRON_NOW.toISOString(),
    })

    // Second run (Cron retry) must be completely idempotent and send 0 pushes
    sendNotification.mockClear()
    const secondSummary = await useCase.execute()

    expect(secondSummary).toEqual({
      usersProcessed: 1,
      alertsSent: 0,
      expiredCleaned: 0,
      errors: 0,
    })
    expect(sendNotification).not.toHaveBeenCalled()
  })

  it('cleans up 410 Gone expired subscriptions while logging success when another device receives the alert', async () => {
    const pushRepo = createInMemoryPushRepo([
      makeSubscription(
        'sub-active',
        'user-1',
        'https://push.example.com/user-1/active'
      ),
      makeSubscription(
        'sub-gone',
        'user-1',
        'https://push.example.com/user-1/gone-410'
      ),
    ])
    const logRepo = createInMemoryLogRepo()
    const serviceRepo = createStubServiceRepo({
      'user-1': [makeService({ id: 'svc-1', name: 'Energía', billingDay: 16 })],
    })

    const webPushGateway: WebPushGateway = {
      sendNotification: vi.fn(async (target) => {
        if (target.endpoint.includes('gone-410')) {
          return { ok: false, expired: true }
        }
        return { ok: true }
      }),
    }

    const summary = await sendDueServicePushRemindersUseCase({
      pushSubscriptionRepository: pushRepo,
      notificationLogRepository: logRepo,
      serviceRepository: serviceRepo,
      webPushGateway,
      now: () => CRON_NOW,
    })

    expect(summary).toEqual({
      usersProcessed: 1,
      alertsSent: 1,
      expiredCleaned: 1,
      errors: 0,
    })
    expect(pushRepo.records.has('sub-active')).toBe(true)
    expect(pushRepo.records.has('sub-gone')).toBe(false)
    expect(
      logRepo.records.has('user-1_SERVICE_WEB_PUSH_svc-1_2026-04_DAYS_BEFORE_1')
    ).toBe(true)
  })

  it('does not record an idempotency log when all devices fail or expire', async () => {
    const pushRepo = createInMemoryPushRepo([
      makeSubscription(
        'sub-gone',
        'user-1',
        'https://push.example.com/user-1/gone-410'
      ),
      makeSubscription(
        'sub-error',
        'user-1',
        'https://push.example.com/user-1/error-503'
      ),
    ])
    const logRepo = createInMemoryLogRepo()
    const serviceRepo = createStubServiceRepo({
      'user-1': [makeService({ id: 'svc-1', name: 'Gas', billingDay: 14 })],
    })

    const webPushGateway: WebPushGateway = {
      sendNotification: vi.fn(async (target) => {
        if (target.endpoint.includes('gone-410')) {
          return { ok: false, expired: true }
        }
        return { ok: false }
      }),
    }

    const summary = await sendDueServicePushRemindersUseCase({
      pushSubscriptionRepository: pushRepo,
      notificationLogRepository: logRepo,
      serviceRepository: serviceRepo,
      webPushGateway,
      now: () => CRON_NOW,
    })

    expect(summary).toEqual({
      usersProcessed: 1,
      alertsSent: 0,
      expiredCleaned: 1,
      errors: 1,
    })
    expect(pushRepo.records.has('sub-gone')).toBe(false)
    expect(pushRepo.records.has('sub-error')).toBe(true)
    expect(logRepo.records.size).toBe(0)
  })

  it('reuses grouped subscriptions in memory across multiple due services and prunes expired endpoints immediately', async () => {
    const pushRepo = createInMemoryPushRepo([
      makeSubscription(
        'sub-active',
        'user-1',
        'https://push.example.com/user-1/active'
      ),
      makeSubscription(
        'sub-gone',
        'user-1',
        'https://push.example.com/user-1/gone-410'
      ),
    ])
    const listByUserIdSpy = vi.spyOn(pushRepo, 'listByUserId')
    const logRepo = createInMemoryLogRepo()
    const serviceRepo = createStubServiceRepo({
      'user-1': [
        makeService({ id: 'svc-1', name: 'Internet', billingDay: 15 }),
        makeService({ id: 'svc-2', name: 'Energía', billingDay: 16 }),
      ],
    })

    const sendNotification = vi.fn(async (target: { endpoint: string }) => {
      if (target.endpoint.includes('gone-410')) {
        return { ok: false, expired: true }
      }
      return { ok: true }
    })

    const summary = await sendDueServicePushRemindersUseCase({
      pushSubscriptionRepository: pushRepo,
      notificationLogRepository: logRepo,
      serviceRepository: serviceRepo,
      webPushGateway: { sendNotification },
      now: () => CRON_NOW,
    })

    expect(summary).toEqual({
      usersProcessed: 1,
      alertsSent: 2,
      expiredCleaned: 1,
      errors: 0,
    })
    expect(listByUserIdSpy).not.toHaveBeenCalled()
    // 2 devices on first alert + 1 surviving device on second alert (expired pruned in memory)
    expect(sendNotification).toHaveBeenCalledTimes(3)
    expect(logRepo.records.size).toBe(2)
  })
})
