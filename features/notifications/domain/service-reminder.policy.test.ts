import { describe, expect, it } from 'vitest'

import {
  buildServiceWebPushLogId,
  evaluateServiceReminder,
  getBogotaCalendarDate,
  type ServiceReminderCandidate,
} from '@/features/notifications/domain/service-reminder.policy'
import type { ServicePayment } from '@/features/services/domain/service.entity'

function makeService(
  overrides: Partial<ServiceReminderCandidate> = {}
): ServiceReminderCandidate {
  return {
    id: 'svc-internet',
    name: 'Internet',
    billingDay: 15,
    startPeriod: '2026-01',
    status: 'ACTIVE',
    ...overrides,
  }
}

function makePayment(overrides: Partial<ServicePayment> = {}): ServicePayment {
  return {
    id: 'svc-internet_2026-04',
    userId: 'user-1',
    serviceId: 'svc-internet',
    period: '2026-04',
    paidAt: '2026-04-10T15:00:00.000Z',
    receiptUrl: 'https://example.com/receipt.webp',
    receiptType: 'IMAGE',
    receiptPath: 'receipts/user-1/svc-internet/2026-04.webp',
    status: 'ACTIVE',
    ...overrides,
  }
}

describe('evaluateServiceReminder', () => {
  it('triggers DAYS_BEFORE_3 exactly 3 days before the billing day', () => {
    const result = evaluateServiceReminder(makeService(), '2026-04-12')

    expect(result).toEqual({
      serviceId: 'svc-internet',
      serviceName: 'Internet',
      period: '2026-04',
      dueDay: 15,
      dueDate: '2026-04-15',
      triggerType: 'DAYS_BEFORE_3',
      title: 'Próximo vencimiento',
      body: 'Tu servicio Internet vence en 3 días (día 15).',
    })
  })

  it('triggers DAYS_BEFORE_1 exactly 1 day before the billing day', () => {
    const result = evaluateServiceReminder(makeService(), '2026-04-14')

    expect(result).toEqual({
      serviceId: 'svc-internet',
      serviceName: 'Internet',
      period: '2026-04',
      dueDay: 15,
      dueDate: '2026-04-15',
      triggerType: 'DAYS_BEFORE_1',
      title: 'Servicio vence mañana',
      body: 'Mañana vence tu servicio Internet (día 15).',
    })
  })

  it('triggers DUE_TODAY on the exact billing day', () => {
    const result = evaluateServiceReminder(makeService(), '2026-04-15')

    expect(result).toEqual({
      serviceId: 'svc-internet',
      serviceName: 'Internet',
      period: '2026-04',
      dueDay: 15,
      dueDate: '2026-04-15',
      triggerType: 'DUE_TODAY',
      title: 'Servicio vence hoy',
      body: 'Hoy vence tu servicio Internet.',
    })
  })

  it('triggers OVERDUE_1 the day after the billing day when still unpaid', () => {
    const result = evaluateServiceReminder(makeService(), '2026-04-16')

    expect(result).toEqual({
      serviceId: 'svc-internet',
      serviceName: 'Internet',
      period: '2026-04',
      dueDay: 15,
      dueDate: '2026-04-15',
      triggerType: 'OVERDUE_1',
      title: 'Servicio vencido',
      body: 'Tu servicio Internet venció ayer y sigue pendiente de pago.',
    })
  })

  it('returns null when the service is already paid for the target month', () => {
    const paidService = makeService({
      payments: [makePayment({ period: '2026-04' })],
    })

    expect(evaluateServiceReminder(paidService, '2026-04-12')).toBeNull()
    expect(evaluateServiceReminder(paidService, '2026-04-14')).toBeNull()
    expect(evaluateServiceReminder(paidService, '2026-04-15')).toBeNull()
    expect(evaluateServiceReminder(paidService, '2026-04-16')).toBeNull()

    // Also works when payments are supplied as the third parameter
    expect(
      evaluateServiceReminder(makeService(), '2026-04-15', [
        makePayment({ period: '2026-04' }),
      ])
    ).toBeNull()
  })

  it('still triggers reminder when the month payment was voided', () => {
    const result = evaluateServiceReminder(makeService(), '2026-04-15', [
      makePayment({ period: '2026-04', status: 'VOIDED' }),
    ])

    expect(result?.triggerType).toBe('DUE_TODAY')
  })

  it('returns null for archived services or non-trigger days', () => {
    expect(
      evaluateServiceReminder(makeService({ status: 'ARCHIVED' }), '2026-04-15')
    ).toBeNull()

    expect(evaluateServiceReminder(makeService(), '2026-04-11')).toBeNull()
    expect(evaluateServiceReminder(makeService(), '2026-04-13')).toBeNull()
    expect(evaluateServiceReminder(makeService(), '2026-04-17')).toBeNull()
  })

  it('evaluates UTC Date instances strictly in America/Bogota timezone', () => {
    // 2026-04-15T03:00:00Z is 2026-04-14 22:00 in America/Bogota (UTC-5)
    const lateNightBogota = new Date('2026-04-15T03:00:00.000Z')
    expect(getBogotaCalendarDate(lateNightBogota).isoDate).toBe('2026-04-14')
    expect(
      evaluateServiceReminder(makeService(), lateNightBogota)?.triggerType
    ).toBe('DAYS_BEFORE_1')

    // 2026-04-15T13:00:00Z is 2026-04-15 08:00 in America/Bogota (Cron schedule)
    const cronTimeBogota = new Date('2026-04-15T13:00:00.000Z')
    expect(getBogotaCalendarDate(cronTimeBogota).isoDate).toBe('2026-04-15')
    expect(
      evaluateServiceReminder(makeService(), cronTimeBogota)?.triggerType
    ).toBe('DUE_TODAY')
  })

  it('handles month boundaries and clamped short-month billing days accurately', () => {
    // April 29 -> May 2 is 3 days ahead (period 2026-05), even if April is paid
    const earlyMonthService = makeService({
      name: 'Arriendo',
      billingDay: 2,
      payments: [makePayment({ period: '2026-04' })],
    })
    const crossMonthAhead = evaluateServiceReminder(
      earlyMonthService,
      '2026-04-29'
    )
    expect(crossMonthAhead).toMatchObject({
      period: '2026-05',
      dueDay: 2,
      triggerType: 'DAYS_BEFORE_3',
      body: 'Tu servicio Arriendo vence en 3 días (día 2).',
    })

    // April 1 -> March 31 was yesterday (period 2026-03)
    const endOfMonthService = makeService({
      name: 'Energía',
      billingDay: 31,
    })
    const crossMonthOverdue = evaluateServiceReminder(
      endOfMonthService,
      '2026-04-01'
    )
    expect(crossMonthOverdue).toMatchObject({
      period: '2026-03',
      dueDay: 31,
      triggerType: 'OVERDUE_1',
    })

    // February 2026 has 28 days: billingDay 31 clamps to day 28
    const febBefore3 = evaluateServiceReminder(endOfMonthService, '2026-02-25')
    expect(febBefore3).toMatchObject({
      period: '2026-02',
      dueDay: 28,
      dueDate: '2026-02-28',
      triggerType: 'DAYS_BEFORE_3',
      body: 'Tu servicio Energía vence en 3 días (día 28).',
    })

    // Does not trigger OVERDUE_1 for a period prior to startPeriod
    const newService = makeService({
      billingDay: 30,
      startPeriod: '2026-05',
    })
    expect(evaluateServiceReminder(newService, '2026-05-01')).toBeNull()
  })

  it('builds the deterministic idempotency key for notification_logs', () => {
    expect(
      buildServiceWebPushLogId({
        userId: 'uid-123',
        serviceId: 'svc-456',
        period: '2026-04',
        triggerType: 'DAYS_BEFORE_3',
      })
    ).toBe('uid-123_SERVICE_WEB_PUSH_svc-456_2026-04_DAYS_BEFORE_3')
  })
})
