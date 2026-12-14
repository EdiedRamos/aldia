import {
  formatPeriod,
  getBogotaDateParts,
  parsePeriod,
} from '@/core/domain/period'
import {
  DEMO_TTL_MS,
  type DemoSeedContactRecord,
  type DemoSeedLoanRecord,
  type DemoSeedServicePaymentRecord,
  type DemoSeedServiceRecord,
  type DemoWorkspaceSeedBundle,
} from '@/features/demo/domain/demo-seed.types'
import type { Loan } from '@/features/loans/domain/loan.entity'
import {
  applyPaymentToLoan,
  calculateLoanSchedule,
  parseIsoDateToUtcMs,
} from '@/features/loans/domain/loan-schedule.calculator'

const MS_PER_DAY = 24 * 60 * 60 * 1000

function addDaysToIsoDate(isoDate: string, days: number): string {
  const baseMs = parseIsoDateToUtcMs(isoDate)
  const target = new Date(baseMs + Math.trunc(days) * MS_PER_DAY)

  return `${String(target.getUTCFullYear()).padStart(4, '0')}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(target.getUTCDate()).padStart(2, '0')}`
}

function getPreviousPeriod(period: string): string {
  const { year, month } = parsePeriod(period)
  if (month === 1) {
    return formatPeriod(year - 1, 12)
  }
  return formatPeriod(year, month - 1)
}

function isoDateToMiddayBogotaDate(isoDate: string): Date {
  const [yearStr, monthStr, dayStr] = isoDate.split('-')
  // 12:00 America/Bogota == 17:00 UTC
  return new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr), 17, 0, 0)
  )
}

function buildDemoContacts(
  userId: string,
  expiresAt: Date
): DemoSeedContactRecord[] {
  return [
    {
      id: `demo_${userId}_contact_camila`,
      userId,
      name: 'Camila Restrepo',
      phone: '+573000001001',
      guarantorContactId: null,
      photoPath: null,
      notes: 'Contacto de ejemplo — Préstamo con abonos parciales',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
    {
      id: `demo_${userId}_contact_andres`,
      userId,
      name: 'Andrés Felipe Gómez',
      phone: '+573000001002',
      guarantorContactId: null,
      photoPath: null,
      notes: 'Contacto de ejemplo — Cuota próxima a vencer',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
    {
      id: `demo_${userId}_contact_laura`,
      userId,
      name: 'Laura Sofía Martínez',
      phone: '+573000001003',
      guarantorContactId: null,
      photoPath: null,
      notes: 'Contacto de ejemplo — Préstamo saldado',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
  ]
}

function buildDemoLoans(
  userId: string,
  todayIso: string,
  contacts: DemoSeedContactRecord[],
  expiresAt: Date
): DemoSeedLoanRecord[] {
  const [camila, andres, laura] = contacts
  const nowIso = isoDateToMiddayBogotaDate(todayIso).toISOString()

  // 1. Loan with partial payments & remaining balance (DECLINING_BALANCE, $1.500.000 COP)
  const partialDisbursementDate = addDaysToIsoDate(todayIso, -45)
  const partialDueDates = [
    addDaysToIsoDate(todayIso, -15),
    addDaysToIsoDate(todayIso, 15),
    addDaysToIsoDate(todayIso, 45),
  ]
  const partialSchedule = calculateLoanSchedule({
    principalAmount: 1_500_000,
    interestRate: 2.5,
    interestModel: 'DECLINING_BALANCE',
    disbursementDate: partialDisbursementDate,
    installmentCount: 3,
    dueDates: partialDueDates,
  })

  const partialBaseLoan: Loan = {
    id: `demo_${userId}_loan_partial`,
    userId,
    contactId: camila.id,
    direction: 'LENT',
    principalAmount: 1_500_000,
    interestRate: partialSchedule.interestRate,
    interestModel: 'DECLINING_BALANCE',
    totalPrincipalDue: partialSchedule.totalPrincipalDue,
    totalInterestDue: partialSchedule.totalInterestDue,
    paidPrincipal: 0,
    paidInterest: 0,
    installments: partialSchedule.installments,
    payments: [],
    disbursementDate: partialDisbursementDate,
    disbursementReceiptPath: null,
    monthlyBillingDay: partialSchedule.monthlyBillingDay,
    nextInterestDueDate: partialSchedule.nextInterestDueDate,
    status: 'ACTIVE',
    parentLoanId: null,
    notes: 'Capital para inventario de tienda — con abonos parciales',
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  const firstInstallmentTotal =
    partialSchedule.installments[0].principalDue +
    partialSchedule.installments[0].interestDue
  const afterFirstPayment = applyPaymentToLoan(
    partialBaseLoan,
    firstInstallmentTotal,
    {
      id: 'demo_pay_1',
      paidAt: addDaysToIsoDate(todayIso, -16),
      receiptPath: null,
      notes: 'Transferencia Nequi — Cuota 1 completa',
    }
  )
  const afterSecondPayment = applyPaymentToLoan(
    {
      ...partialBaseLoan,
      installments: afterFirstPayment.installments,
      payments: afterFirstPayment.payments,
      paidPrincipal: afterFirstPayment.paidPrincipal,
      paidInterest: afterFirstPayment.paidInterest,
      totalInterestDue: afterFirstPayment.totalInterestDue,
      nextInterestDueDate: afterFirstPayment.nextInterestDueDate,
      status: afterFirstPayment.status,
    },
    200_000,
    {
      id: 'demo_pay_2',
      paidAt: addDaysToIsoDate(todayIso, -4),
      receiptPath: null,
      notes: 'Abono parcial por Bancolombia a la cuota 2',
    }
  )

  const partialLoan: DemoSeedLoanRecord = {
    id: partialBaseLoan.id,
    userId,
    contactId: camila.id,
    direction: 'LENT',
    principalAmount: partialBaseLoan.principalAmount,
    interestRate: partialBaseLoan.interestRate,
    interestModel: partialBaseLoan.interestModel,
    totalPrincipalDue: partialBaseLoan.totalPrincipalDue,
    totalInterestDue: afterSecondPayment.totalInterestDue,
    paidPrincipal: afterSecondPayment.paidPrincipal,
    paidInterest: afterSecondPayment.paidInterest,
    installments: afterSecondPayment.installments,
    payments: afterSecondPayment.payments,
    disbursementDate: partialBaseLoan.disbursementDate,
    disbursementReceiptPath: null,
    monthlyBillingDay: null,
    nextInterestDueDate: afterSecondPayment.nextInterestDueDate,
    status: afterSecondPayment.status,
    parentLoanId: null,
    notes: partialBaseLoan.notes ?? '',
    isDemo: true,
    expiresAt,
  }

  // 2. Loan due soon (SINGLE_PAYMENT, $600.000 COP, due in 3 days)
  const upcomingDisbursementDate = addDaysToIsoDate(todayIso, -27)
  const upcomingDueDate = addDaysToIsoDate(todayIso, 3)
  const upcomingSchedule = calculateLoanSchedule({
    principalAmount: 600_000,
    interestRate: 5,
    interestModel: 'SINGLE_PAYMENT',
    disbursementDate: upcomingDisbursementDate,
    dueDates: [upcomingDueDate],
  })

  const upcomingLoan: DemoSeedLoanRecord = {
    id: `demo_${userId}_loan_upcoming`,
    userId,
    contactId: andres.id,
    direction: 'LENT',
    principalAmount: 600_000,
    interestRate: upcomingSchedule.interestRate,
    interestModel: 'SINGLE_PAYMENT',
    totalPrincipalDue: upcomingSchedule.totalPrincipalDue,
    totalInterestDue: upcomingSchedule.totalInterestDue,
    paidPrincipal: 0,
    paidInterest: 0,
    installments: upcomingSchedule.installments,
    payments: [],
    disbursementDate: upcomingDisbursementDate,
    disbursementReceiptPath: null,
    monthlyBillingDay: null,
    nextInterestDueDate: null,
    status: 'ACTIVE',
    parentLoanId: null,
    notes: 'Préstamo de corto plazo — vence en 3 días',
    isDemo: true,
    expiresAt,
  }

  // 3. Loan 100% paid (NO_INTEREST, $400.000 COP, 2 installments paid)
  const paidDisbursementDate = addDaysToIsoDate(todayIso, -65)
  const paidDueDates = [
    addDaysToIsoDate(todayIso, -35),
    addDaysToIsoDate(todayIso, -5),
  ]
  const paidSchedule = calculateLoanSchedule({
    principalAmount: 400_000,
    interestRate: 0,
    interestModel: 'NO_INTEREST',
    disbursementDate: paidDisbursementDate,
    installmentCount: 2,
    dueDates: paidDueDates,
  })

  const paidBaseLoan: Loan = {
    id: `demo_${userId}_loan_paid`,
    userId,
    contactId: laura.id,
    direction: 'LENT',
    principalAmount: 400_000,
    interestRate: paidSchedule.interestRate,
    interestModel: 'NO_INTEREST',
    totalPrincipalDue: paidSchedule.totalPrincipalDue,
    totalInterestDue: paidSchedule.totalInterestDue,
    paidPrincipal: 0,
    paidInterest: 0,
    installments: paidSchedule.installments,
    payments: [],
    disbursementDate: paidDisbursementDate,
    disbursementReceiptPath: null,
    monthlyBillingDay: null,
    nextInterestDueDate: null,
    status: 'ACTIVE',
    parentLoanId: null,
    notes: 'Préstamo familiar sin interés — saldado al 100%',
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  const paidStep1 = applyPaymentToLoan(paidBaseLoan, 200_000, {
    id: 'demo_pay_3',
    paidAt: addDaysToIsoDate(todayIso, -36),
    receiptPath: null,
    notes: 'Transferencia Daviplata — Cuota 1',
  })
  const paidStep2 = applyPaymentToLoan(
    {
      ...paidBaseLoan,
      installments: paidStep1.installments,
      payments: paidStep1.payments,
      paidPrincipal: paidStep1.paidPrincipal,
      paidInterest: paidStep1.paidInterest,
      totalInterestDue: paidStep1.totalInterestDue,
      nextInterestDueDate: paidStep1.nextInterestDueDate,
      status: paidStep1.status,
    },
    200_000,
    {
      id: 'demo_pay_4',
      paidAt: addDaysToIsoDate(todayIso, -6),
      receiptPath: null,
      notes: 'Cancelación total — Cuota 2',
    }
  )

  const paidLoan: DemoSeedLoanRecord = {
    id: paidBaseLoan.id,
    userId,
    contactId: laura.id,
    direction: 'LENT',
    principalAmount: paidBaseLoan.principalAmount,
    interestRate: paidBaseLoan.interestRate,
    interestModel: paidBaseLoan.interestModel,
    totalPrincipalDue: paidBaseLoan.totalPrincipalDue,
    totalInterestDue: paidStep2.totalInterestDue,
    paidPrincipal: paidStep2.paidPrincipal,
    paidInterest: paidStep2.paidInterest,
    installments: paidStep2.installments,
    payments: paidStep2.payments,
    disbursementDate: paidBaseLoan.disbursementDate,
    disbursementReceiptPath: null,
    monthlyBillingDay: null,
    nextInterestDueDate: null,
    status: paidStep2.status,
    parentLoanId: null,
    notes: paidBaseLoan.notes ?? '',
    isDemo: true,
    expiresAt,
  }

  return [partialLoan, upcomingLoan, paidLoan]
}

function buildDemoServicesAndPayments(
  userId: string,
  todayBogota: ReturnType<typeof getBogotaDateParts>,
  expiresAt: Date
): {
  services: DemoSeedServiceRecord[]
  servicePayments: DemoSeedServicePaymentRecord[]
} {
  const currentPeriod = todayBogota.period
  const previousPeriod = getPreviousPeriod(currentPeriod)
  const lastDayOfCurrentMonth = new Date(
    Date.UTC(todayBogota.year, todayBogota.month, 0)
  ).getUTCDate()

  // Due in exactly 2 days relative to todayBogota
  const dueIn2DaysIso = addDaysToIsoDate(todayBogota.isoDate, 2)
  const dueIn2DaysPeriod = dueIn2DaysIso.slice(0, 7)
  const dueIn2DaysDay = Number(dueIn2DaysIso.split('-')[2])

  // Pending in the current month (billingDay >= todayBogota.day, distinct from +2d when possible)
  const pendingMonthBillingDay = Math.min(
    lastDayOfCurrentMonth,
    Math.max(todayBogota.day, Math.min(28, todayBogota.day + 10))
  )

  const energyServiceId = `demo_${userId}_svc_energia`
  const internetServiceId = `demo_${userId}_svc_internet`
  const waterServiceId = `demo_${userId}_svc_acueducto`
  const streamingServiceId = `demo_${userId}_svc_streaming`

  const services: DemoSeedServiceRecord[] = [
    {
      id: energyServiceId,
      userId,
      name: 'Energía Eléctrica (EPM)',
      billingDay: 10,
      startPeriod: previousPeriod,
      paymentUrl: 'https://www.epm.com.co',
      referenceCode: 'EPM-{YYYY}{MM}-8421',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
    {
      id: internetServiceId,
      userId,
      name: 'Internet Fibra Óptica',
      billingDay: dueIn2DaysDay,
      startPeriod: previousPeriod,
      paymentUrl: 'https://www.movistar.co',
      referenceCode: 'FIBRA-{MM}{YY}-3904',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
    {
      id: waterServiceId,
      userId,
      name: 'Acueducto y Alcantarillado',
      billingDay: pendingMonthBillingDay,
      startPeriod: previousPeriod,
      paymentUrl: null,
      referenceCode: 'ACU-{YYYY}-{MM}-109',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
    {
      id: streamingServiceId,
      userId,
      name: 'Suscripción Streaming + Cloud',
      billingDay: 5,
      startPeriod: previousPeriod,
      paymentUrl: null,
      referenceCode: 'SUB-{YYYY}{MM}',
      status: 'ACTIVE',
      isDemo: true,
      expiresAt,
    },
  ]

  const prevMonthPaidAt = isoDateToMiddayBogotaDate(
    addDaysToIsoDate(todayBogota.isoDate, -30)
  )
  const currentMonthPaidAt = isoDateToMiddayBogotaDate(
    addDaysToIsoDate(todayBogota.isoDate, -3)
  )

  const makePayment = (
    serviceId: string,
    period: string,
    paidAt: Date
  ): DemoSeedServicePaymentRecord => ({
    id: `${serviceId}_${period}`,
    userId,
    serviceId,
    period,
    paidAt,
    receiptUrl: '',
    receiptType: 'IMAGE',
    receiptPath: '',
    status: 'ACTIVE',
    voidedAt: null,
    voidReason: null,
    isDemo: true,
    expiresAt,
  })

  const servicePayments: DemoSeedServicePaymentRecord[] = [
    // Energía Eléctrica: UP_TO_DATE (previous + current paid)
    makePayment(energyServiceId, previousPeriod, prevMonthPaidAt),
    makePayment(energyServiceId, currentPeriod, currentMonthPaidAt),

    // Internet Fibra Óptica: due in 2 days
    makePayment(internetServiceId, previousPeriod, prevMonthPaidAt),
    ...(dueIn2DaysPeriod !== currentPeriod
      ? [makePayment(internetServiceId, currentPeriod, currentMonthPaidAt)]
      : []),

    // Acueducto: PENDING for current month (only previous period paid)
    makePayment(waterServiceId, previousPeriod, prevMonthPaidAt),

    // Suscripción Streaming + Cloud: UP_TO_DATE (previous + current paid)
    makePayment(streamingServiceId, previousPeriod, prevMonthPaidAt),
    makePayment(streamingServiceId, currentPeriod, currentMonthPaidAt),
  ]

  return { services, servicePayments }
}

/**
 * Pure deterministic builder for an isolated portfolio demo workspace in COP,
 * anchored to Colombia business time (`America/Bogota`) with 24-hour TTL metadata.
 */
export function buildDemoWorkspaceSeedBundle(
  userId: string,
  now: Date = new Date()
): DemoWorkspaceSeedBundle {
  const todayBogota = getBogotaDateParts(now)
  const expiresAt = new Date(now.getTime() + DEMO_TTL_MS)

  const contacts = buildDemoContacts(userId, expiresAt)
  const loans = buildDemoLoans(userId, todayBogota.isoDate, contacts, expiresAt)
  const { services, servicePayments } = buildDemoServicesAndPayments(
    userId,
    todayBogota,
    expiresAt
  )

  return {
    userId,
    expiresAt,
    contacts,
    loans,
    services,
    servicePayments,
  }
}
