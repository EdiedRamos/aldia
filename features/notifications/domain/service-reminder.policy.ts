import {
  comparePeriods,
  formatPeriod,
  getNextPeriod,
  isValidPeriod,
  parsePeriod,
} from '@/core/domain/period'
import {
  isActiveServicePayment,
  type ServicePayment,
  type ServiceStatus,
} from '@/features/services/domain/service.entity'

export const BOGOTA_TIMEZONE = 'America/Bogota'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const ISO_DATE_REGEX = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export type ServiceReminderTriggerType =
  'DAYS_BEFORE_3' | 'DAYS_BEFORE_1' | 'DUE_TODAY' | 'OVERDUE_1'

export interface ServiceReminderCandidate {
  id: string
  name: string
  billingDay: number
  startPeriod: string
  status: ServiceStatus
  payments?: ServicePayment[]
}

export interface ServiceReminderEvaluation {
  serviceId: string
  serviceName: string
  period: string
  dueDay: number
  dueDate: string
  triggerType: ServiceReminderTriggerType
  title: string
  body: string
}

export interface BogotaCalendarDate {
  year: number
  month: number
  day: number
  isoDate: string
  period: string
}

/**
 * Resolves a `Date` or `YYYY-MM-DD` string into deterministic calendar parts
 * in `America/Bogota` timezone.
 */
export function getBogotaCalendarDate(
  input: Date | string = new Date()
): BogotaCalendarDate {
  if (typeof input === 'string') {
    const trimmed = input.trim()
    const match = ISO_DATE_REGEX.exec(trimmed)
    if (match) {
      const year = Number(match[1])
      const month = Number(match[2])
      const day = Number(match[3])
      return {
        year,
        month,
        day,
        isoDate: trimmed,
        period: formatPeriod(year, month),
      }
    }
  }

  const parsedDate = input instanceof Date ? input : new Date(input)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BOGOTA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsedDate)

  const yearStr = parts.find((part) => part.type === 'year')?.value ?? '1970'
  const monthStr = parts.find((part) => part.type === 'month')?.value ?? '01'
  const dayStr = parts.find((part) => part.type === 'day')?.value ?? '01'

  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)

  return {
    year,
    month,
    day,
    isoDate: `${yearStr}-${monthStr}-${dayStr}`,
    period: formatPeriod(year, month),
  }
}

function getPreviousPeriod(period: string): string {
  const { year, month } = parsePeriod(period)
  if (month === 1) {
    return formatPeriod(year - 1, 12)
  }
  return formatPeriod(year, month - 1)
}

function getClampedDueDay(
  year: number,
  month: number,
  billingDay: number
): number {
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Math.min(lastDayOfMonth, Math.max(1, Math.floor(billingDay)))
}

function buildReminderContent(
  serviceName: string,
  dueDay: number,
  triggerType: ServiceReminderTriggerType
): { title: string; body: string } {
  switch (triggerType) {
    case 'DAYS_BEFORE_3':
      return {
        title: 'Próximo vencimiento',
        body: `Tu servicio ${serviceName} vence en 3 días (día ${dueDay}).`,
      }
    case 'DAYS_BEFORE_1':
      return {
        title: 'Servicio vence mañana',
        body: `Mañana vence tu servicio ${serviceName} (día ${dueDay}).`,
      }
    case 'DUE_TODAY':
      return {
        title: 'Servicio vence hoy',
        body: `Hoy vence tu servicio ${serviceName}.`,
      }
    case 'OVERDUE_1':
      return {
        title: 'Servicio vencido',
        body: `Tu servicio ${serviceName} venció ayer y sigue pendiente de pago.`,
      }
  }
}

/**
 * Pure domain rule that determines whether an active service requires a Web Push
 * reminder on `todayBogota` (evaluated strictly in `America/Bogota` calendar dates).
 *
 * Checks previous, current, and next billing periods so month/year boundaries
 * (e.g. April 29 for a May 2 due date, or April 1 for a March 31 due date)
 * and short months (clamping day 31 to Feb 28/29) are handled accurately.
 */
export function evaluateServiceReminder(
  service: ServiceReminderCandidate,
  todayBogota: Date | string,
  payments?: ServicePayment[]
): ServiceReminderEvaluation | null {
  if (service.status !== 'ACTIVE') {
    return null
  }

  const effectivePayments = payments ?? service.payments ?? []
  const paidPeriods = new Set(
    effectivePayments
      .filter(
        (payment) =>
          payment.serviceId === service.id && isActiveServicePayment(payment)
      )
      .map((payment) => payment.period)
  )

  const today = getBogotaCalendarDate(todayBogota)
  const todayUtcMs = Date.UTC(today.year, today.month - 1, today.day)

  const candidatePeriods = [
    getPreviousPeriod(today.period),
    today.period,
    getNextPeriod(today.period),
  ]

  for (const period of candidatePeriods) {
    if (
      isValidPeriod(service.startPeriod) &&
      comparePeriods(period, service.startPeriod) < 0
    ) {
      continue
    }

    if (paidPeriods.has(period)) {
      continue
    }

    const { year, month } = parsePeriod(period)
    const dueDay = getClampedDueDay(year, month, service.billingDay)
    const dueDateUtcMs = Date.UTC(year, month - 1, dueDay)
    const diffDays = Math.round((dueDateUtcMs - todayUtcMs) / MS_PER_DAY)

    let triggerType: ServiceReminderTriggerType | null = null
    if (diffDays === 3) {
      triggerType = 'DAYS_BEFORE_3'
    } else if (diffDays === 1) {
      triggerType = 'DAYS_BEFORE_1'
    } else if (diffDays === 0) {
      triggerType = 'DUE_TODAY'
    } else if (diffDays === -1) {
      triggerType = 'OVERDUE_1'
    }

    if (!triggerType) {
      continue
    }

    const { title, body } = buildReminderContent(
      service.name,
      dueDay,
      triggerType
    )

    return {
      serviceId: service.id,
      serviceName: service.name,
      period,
      dueDay,
      dueDate: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`,
      triggerType,
      title,
      body,
    }
  }

  return null
}

/**
 * Builds the deterministic Firestore document ID for Web Push service reminder
 * idempotency in `notification_logs`.
 */
export function buildServiceWebPushLogId(params: {
  userId: string
  serviceId: string
  period: string
  triggerType: ServiceReminderTriggerType
}): string {
  return `${params.userId}_SERVICE_WEB_PUSH_${params.serviceId}_${params.period}_${params.triggerType}`
}
