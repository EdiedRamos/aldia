import {
  formatCurrency,
  getLoanTotals,
  getOpenEndedInterestBreakdown,
  isOpenEndedWithInterest,
  roundCurrency,
  type Loan,
  type LoanEffectiveStatus,
  type LoanInstallment,
  type LoanInterestModel,
  type LoanPayment,
  type LoanTotals,
  type OpenEndedInterestBreakdown,
} from '@/features/loans/domain/loan.entity'
import {
  formatIsoDateDisplay,
  getOpenEndedCurrentInterestDue,
  ISO_DATE_REGEX,
} from '@/features/loans/domain/loan-schedule.calculator'

export const STATEMENT_TIMEZONE = 'America/Bogota'
export const MAX_STATEMENT_RECENT_MOVEMENTS = 5

export interface LoanStatementLoanInput extends Loan {
  contact: {
    name: string
  }
  guarantorContact: {
    name: string
  } | null
  isViaIntermediary: boolean
  effectiveStatus: LoanEffectiveStatus
  isOverdue: boolean
  overdueDays: number
  nextInstallment: LoanInstallment | null
  totals?: LoanTotals
  openEndedBreakdown?: OpenEndedInterestBreakdown | null
  currentCycleInterestDue?: number
}

export type LoanStatementStatusTone = 'emerald' | 'amber' | 'slate'

export type LoanStatementStatusLabel =
  'Al día' | 'Con saldo pendiente' | 'Saldado' | 'Refinanciado' | 'Archivado'

export interface LoanStatementStatusBadge {
  label: LoanStatementStatusLabel
  tone: LoanStatementStatusTone
}

export interface LoanStatementMovement {
  id: string
  dateFormatted: string
  typeLabel: string
  amount: number
  amountFormatted: string
}

export interface LoanStatementOpenEndedSection {
  variant: 'OPEN_ENDED_INTEREST'
  remainingTotalFormatted: string
  capitalAliveFormatted: string
  pendingInterestFormatted: string
  collectedInterestFormatted: string
  hasPendingInterest: boolean
  isOverdue: boolean
  nextInterestDateFormatted: string | null
  nextInterestAmountFormatted: string | null
}

export interface LoanStatementStandardSection {
  variant: 'STANDARD'
  initialAmountFormatted: string
  totalDueFormatted: string
  showTotalDue: boolean
  totalPaidFormatted: string
  remainingTotalFormatted: string
  progressPercent: number
  isOverdue: boolean
  installmentsProgressLabel: string
  nextInstallmentLabel: string | null
  nextInstallmentDateFormatted: string | null
  nextInstallmentAmountFormatted: string | null
}

export interface LoanStatementViewModel {
  cutoffDateTimeFormatted: string
  debtorName: string
  intermediaryName: string | null
  modalityLabel: string
  interestRateLabel: string
  disbursementDateFormatted: string
  financialSection: LoanStatementOpenEndedSection | LoanStatementStandardSection
  recentMovements: LoanStatementMovement[]
  hiddenMovementsCount: number
  totalMovementsCount: number
  statusBadge: LoanStatementStatusBadge
  footerMessage: string
}

const STATEMENT_MODALITY_LABELS: Record<LoanInterestModel, string> = {
  OPEN_ENDED: 'Sin plazo fijo',
  NO_INTEREST: 'Cuotas fijas · Sin interés',
  SINGLE_PAYMENT: 'Pago único al vencimiento',
  INTEREST_ONLY_BALLOON: 'Cuotas · Intereses + capital final',
  DECLINING_BALANCE: 'Cuotas · Saldo decreciente',
}

/**
 * Formats a cutoff date/time strictly in Colombia time (`America/Bogota`).
 */
export function formatStatementCutoffDateTime(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: STATEMENT_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

/**
 * Formats a `Date` into `YYYY-MM-DD` in `America/Bogota` timezone using deterministic parts.
 */
export function formatStatementFileDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STATEMENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const year = parts.find((part) => part.type === 'year')?.value ?? '0000'
  const month = parts.find((part) => part.type === 'month')?.value ?? '01'
  const day = parts.find((part) => part.type === 'day')?.value ?? '01'

  return `${year}-${month}-${day}`
}

/**
 * Builds a clean, ASCII-safe PNG filename: `estado-cuenta-[deudor]-[YYYY-MM-DD].png`.
 */
export function buildLoanStatementFileName(
  debtorName: string,
  generatedAt: Date = new Date()
): string {
  const slug = debtorName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

  const safeSlug = slug.length > 0 ? slug : 'prestamo'
  const datePart = formatStatementFileDate(generatedAt)

  return `estado-cuenta-${safeSlug}-${datePart}.png`
}

/**
 * Formats a payment date in Spanish Colombia format, preserving calendar dates for `YYYY-MM-DD` strings.
 */
export function formatStatementPaymentDate(value: Date | string): string {
  if (typeof value === 'string' && ISO_DATE_REGEX.test(value)) {
    return formatIsoDateDisplay(value)
  }

  const parsed = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return String(value)
  }

  return new Intl.DateTimeFormat('es-CO', {
    timeZone: STATEMENT_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed)
}

/**
 * Classifies a loan payment into a short Spanish movement label (`capital` / `interés` / `cuota`).
 */
export function classifyStatementPaymentType(
  payment: Pick<
    LoanPayment,
    'principalApplied' | 'interestApplied' | 'lateFeeApplied'
  >,
  interestModel: LoanInterestModel
): string {
  const hasPrincipal = payment.principalApplied > 0
  const hasInterest = payment.interestApplied > 0
  const hasLateFee = payment.lateFeeApplied > 0

  if (interestModel === 'OPEN_ENDED') {
    if (hasPrincipal && hasInterest) {
      return 'Capital + interés'
    }
    if (hasPrincipal) {
      return 'Abono a capital'
    }
    if (hasInterest) {
      return 'Pago de interés'
    }
    if (hasLateFee) {
      return 'Pago de mora'
    }
    return 'Abono'
  }

  if (hasLateFee && !hasPrincipal && !hasInterest) {
    return 'Pago de mora'
  }
  if (hasLateFee) {
    return 'Cuota + mora'
  }
  if (hasPrincipal && hasInterest) {
    return 'Cuota'
  }
  if (hasPrincipal) {
    return 'Cuota · Capital'
  }
  if (hasInterest) {
    return 'Cuota · Interés'
  }
  return 'Cuota'
}

function getPaymentSortKey(value: Date | string): number {
  if (value instanceof Date) {
    return value.getTime()
  }

  if (ISO_DATE_REGEX.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    // Midday UTC avoids timezone day-boundary inversion against same-day Bogota timestamps
    return Date.UTC(year, month - 1, day, 12, 0, 0)
  }

  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

function resolveInterestRateLabel(
  interestModel: LoanInterestModel,
  interestRate: number
): string {
  if (interestRate <= 0) {
    return '0% (sin interés)'
  }

  if (interestModel === 'OPEN_ENDED') {
    return `${interestRate}% mensual`
  }

  return `${interestRate}%`
}

function resolveStatusBadge(
  loan: LoanStatementLoanInput,
  totals: LoanTotals,
  openEndedBreakdown: OpenEndedInterestBreakdown | null
): LoanStatementStatusBadge {
  if (loan.status === 'PAID' || totals.remainingTotal <= 0) {
    return { label: 'Saldado', tone: 'emerald' }
  }

  if (loan.status === 'REFINANCED') {
    return { label: 'Refinanciado', tone: 'slate' }
  }

  if (loan.status === 'ARCHIVED') {
    return { label: 'Archivado', tone: 'slate' }
  }

  if (
    loan.effectiveStatus === 'OVERDUE' ||
    loan.isOverdue ||
    (openEndedBreakdown !== null && openEndedBreakdown.pendingInterest > 0) ||
    (loan.interestModel === 'OPEN_ENDED' && loan.interestRate <= 0)
  ) {
    return { label: 'Con saldo pendiente', tone: 'amber' }
  }

  return { label: 'Al día', tone: 'emerald' }
}

function resolveFooterMessage(status: LoanStatementStatusLabel): string {
  switch (status) {
    case 'Saldado':
      return 'Préstamo cancelado en su totalidad. ¡Gracias por tu cumplimiento!'
    case 'Al día':
      return 'Comprobante informativo generado con aldia. ¡Gracias por estar al día!'
    case 'Con saldo pendiente':
      return 'Resumen informativo de tu saldo actual generado con aldia.'
    case 'Refinanciado':
      return 'Este préstamo fue refinanciado. Consulta el nuevo acuerdo vigente.'
    case 'Archivado':
      return 'Registro histórico archivado generado con aldia.'
  }
}

/**
 * Projects an enriched loan into a pure, self-contained view model for `LoanStatementCard`.
 */
export function buildLoanStatementData(
  loan: LoanStatementLoanInput,
  generatedAt: Date = new Date()
): LoanStatementViewModel {
  const totals = loan.totals ?? getLoanTotals(loan)
  const openEndedWithInterest = isOpenEndedWithInterest(loan)
  const openEndedBreakdown = openEndedWithInterest
    ? (loan.openEndedBreakdown ?? getOpenEndedInterestBreakdown(loan))
    : null

  const validPayments = loan.payments
    .map((payment, index) => ({ payment, index }))
    .filter(({ payment }) => payment.status !== 'VOIDED')
    .sort((a, b) => {
      const timeDiff =
        getPaymentSortKey(b.payment.paidAt) -
        getPaymentSortKey(a.payment.paidAt)
      if (timeDiff !== 0) {
        return timeDiff
      }
      return b.index - a.index
    })
    .map(({ payment }) => payment)

  const recentMovements: LoanStatementMovement[] = validPayments
    .slice(0, MAX_STATEMENT_RECENT_MOVEMENTS)
    .map((payment) => ({
      id: payment.id,
      dateFormatted: formatStatementPaymentDate(payment.paidAt),
      typeLabel: classifyStatementPaymentType(payment, loan.interestModel),
      amount: roundCurrency(payment.amount),
      amountFormatted: formatCurrency(payment.amount),
    }))

  const hiddenMovementsCount = Math.max(
    0,
    validPayments.length - MAX_STATEMENT_RECENT_MOVEMENTS
  )

  let financialSection:
    LoanStatementOpenEndedSection | LoanStatementStandardSection

  if (openEndedBreakdown) {
    const cycleInterest =
      loan.currentCycleInterestDue ?? getOpenEndedCurrentInterestDue(loan)
    const nextInterestAmount =
      openEndedBreakdown.pendingInterest > 0
        ? openEndedBreakdown.pendingInterest
        : cycleInterest

    financialSection = {
      variant: 'OPEN_ENDED_INTEREST',
      remainingTotalFormatted: formatCurrency(totals.remainingTotal),
      capitalAliveFormatted: formatCurrency(openEndedBreakdown.capitalAlive),
      pendingInterestFormatted: formatCurrency(
        openEndedBreakdown.pendingInterest
      ),
      collectedInterestFormatted: formatCurrency(
        openEndedBreakdown.collectedInterest
      ),
      hasPendingInterest: openEndedBreakdown.pendingInterest > 0,
      isOverdue: loan.isOverdue,
      nextInterestDateFormatted:
        loan.status === 'ACTIVE' && loan.nextInterestDueDate
          ? formatIsoDateDisplay(loan.nextInterestDueDate)
          : null,
      nextInterestAmountFormatted:
        loan.status === 'ACTIVE' && nextInterestAmount > 0
          ? formatCurrency(nextInterestAmount)
          : null,
    }
  } else {
    const totalInstallments = loan.installments.length
    const paidInstallments = loan.installments.filter(
      (inst) => inst.status === 'PAID'
    ).length

    const installmentsProgressLabel =
      totalInstallments > 0
        ? `${paidInstallments} de ${totalInstallments} ${
            totalInstallments === 1 ? 'cuota pagada' : 'cuotas pagadas'
          }`
        : `${validPayments.length} ${
            validPayments.length === 1
              ? 'abono registrado'
              : 'abonos registrados'
          }`

    const nextInstallmentRemaining = loan.nextInstallment
      ? roundCurrency(
          Math.max(
            0,
            loan.nextInstallment.principalDue +
              loan.nextInstallment.interestDue +
              loan.nextInstallment.lateFeeDue -
              loan.nextInstallment.paidAmount
          )
        )
      : null

    financialSection = {
      variant: 'STANDARD',
      initialAmountFormatted: formatCurrency(loan.principalAmount),
      totalDueFormatted: formatCurrency(totals.totalDue),
      showTotalDue:
        Math.abs(roundCurrency(totals.totalDue - loan.principalAmount)) > 0.01,
      totalPaidFormatted: formatCurrency(totals.totalPaid),
      remainingTotalFormatted: formatCurrency(totals.remainingTotal),
      progressPercent: totals.progressPercent,
      isOverdue: loan.isOverdue,
      installmentsProgressLabel,
      nextInstallmentLabel:
        loan.status === 'ACTIVE' && loan.nextInstallment
          ? loan.isOverdue
            ? `Cuota #${loan.nextInstallment.installmentNumber} vencida`
            : `Próxima cuota #${loan.nextInstallment.installmentNumber}`
          : null,
      nextInstallmentDateFormatted:
        loan.status === 'ACTIVE' && loan.nextInstallment
          ? formatIsoDateDisplay(loan.nextInstallment.dueDate)
          : null,
      nextInstallmentAmountFormatted:
        loan.status === 'ACTIVE' &&
        nextInstallmentRemaining !== null &&
        nextInstallmentRemaining > 0
          ? formatCurrency(nextInstallmentRemaining)
          : null,
    }
  }

  const statusBadge = resolveStatusBadge(loan, totals, openEndedBreakdown)

  return {
    cutoffDateTimeFormatted: formatStatementCutoffDateTime(generatedAt),
    debtorName: loan.contact.name,
    intermediaryName:
      loan.isViaIntermediary && loan.guarantorContact
        ? loan.guarantorContact.name
        : null,
    modalityLabel: STATEMENT_MODALITY_LABELS[loan.interestModel],
    interestRateLabel: resolveInterestRateLabel(
      loan.interestModel,
      loan.interestRate
    ),
    disbursementDateFormatted: formatIsoDateDisplay(loan.disbursementDate),
    financialSection,
    recentMovements,
    hiddenMovementsCount,
    totalMovementsCount: validPayments.length,
    statusBadge,
    footerMessage: resolveFooterMessage(statusBadge.label),
  }
}
