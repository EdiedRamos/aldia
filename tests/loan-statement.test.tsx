// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({
  toBlob: vi.fn(),
  triggerSafeFileDownload: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('html-to-image', () => ({
  toBlob: mocks.toBlob,
}))

vi.mock('@/lib/utils/safe-download', () => ({
  triggerSafeFileDownload: mocks.triggerSafeFileDownload,
}))

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}))

import type { EnrichedLoan } from '@/features/loans/application/get-loans-board.use-case'
import {
  formatCurrency,
  getLoanTotals,
  getOpenEndedInterestBreakdown,
  isOpenEndedWithInterest,
  type Loan,
  type LoanPayment,
} from '@/features/loans/domain/loan.entity'
import {
  evaluateLoanEffectiveStatus,
  formatIsoDateDisplay,
  getOpenEndedCurrentInterestDue,
  requiresLoanReminder,
} from '@/features/loans/domain/loan-schedule.calculator'
import {
  buildLoanStatementData,
  buildLoanStatementFileName,
  classifyStatementPaymentType,
} from '@/features/loans/domain/loan-statement'
import { LoanStatementCard } from '@/features/loans/presentation/components/loan-statement-card'
import { ShareStatementButton } from '@/features/loans/presentation/components/share-statement-button'

function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function buildEnrichedLoan(
  overrides: Partial<Loan> = {},
  extra: Partial<
    Pick<
      EnrichedLoan,
      'contact' | 'guarantorContact' | 'isViaIntermediary' | 'effectivePhone'
    >
  > = {},
  referenceDate: string = '2026-11-27'
): EnrichedLoan {
  const baseLoan: Loan = {
    id: 'loan-1',
    userId: 'user-1',
    contactId: 'contact-1',
    direction: 'LENT',
    principalAmount: 1000000,
    interestRate: 0,
    interestModel: 'NO_INTEREST',
    totalPrincipalDue: 1000000,
    totalInterestDue: 0,
    paidPrincipal: 250000,
    paidInterest: 0,
    installments: [
      {
        installmentNumber: 1,
        dueDate: '2026-12-10',
        principalDue: 500000,
        interestDue: 0,
        lateFeeDue: 0,
        paidAmount: 250000,
        status: 'PARTIAL',
      },
      {
        installmentNumber: 2,
        dueDate: '2027-01-10',
        principalDue: 500000,
        interestDue: 0,
        lateFeeDue: 0,
        paidAmount: 0,
        status: 'PENDING',
      },
    ],
    payments: [
      {
        id: 'pay-1',
        amount: 250000,
        principalApplied: 250000,
        interestApplied: 0,
        lateFeeApplied: 0,
        paidAt: '2026-11-25T15:00:00.000Z',
        receiptPath: null,
        notes: null,
        status: 'APPLIED',
        voidedAt: null,
        voidReason: null,
      },
    ],
    disbursementDate: '2026-11-10',
    disbursementReceiptPath: null,
    monthlyBillingDay: null,
    nextInterestDueDate: null,
    status: 'ACTIVE',
    parentLoanId: null,
    notes: null,
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    ...overrides,
  }

  const evaluated = evaluateLoanEffectiveStatus(baseLoan, referenceDate)
  const totals = getLoanTotals(baseLoan)
  const openEndedBreakdown = isOpenEndedWithInterest(baseLoan)
    ? getOpenEndedInterestBreakdown(baseLoan)
    : null

  return {
    ...baseLoan,
    ...evaluated,
    contact: {
      id: 'contact-1',
      name: 'Laura Gómez',
      phone: '+573001112233',
      guarantorContactId: null,
      status: 'ACTIVE',
    },
    guarantorContact: null,
    effectivePhone: '+573001112233',
    isViaIntermediary: false,
    totals,
    openEndedBreakdown,
    currentCycleInterestDue: getOpenEndedCurrentInterestDue(baseLoan),
    requiresReminder: requiresLoanReminder(baseLoan),
    ...extra,
  }
}

describe('loan-statement domain', () => {
  it('generates an ASCII-safe PNG filename anchored to America/Bogota date', () => {
    // 2026-12-14T02:30:00Z is 2026-12-13 21:30 in America/Bogota (UTC-5)
    const generatedAt = new Date('2026-12-14T02:30:00.000Z')
    expect(buildLoanStatementFileName('Laura Gómez Ñ.', generatedAt)).toBe(
      'estado-cuenta-laura-gomez-n-2026-12-13.png'
    )
  })

  it('classifies open-ended and scheduled payment types accurately', () => {
    expect(
      classifyStatementPaymentType(
        { principalApplied: 200000, interestApplied: 0, lateFeeApplied: 0 },
        'OPEN_ENDED'
      )
    ).toBe('Abono a capital')

    expect(
      classifyStatementPaymentType(
        { principalApplied: 0, interestApplied: 80000, lateFeeApplied: 0 },
        'OPEN_ENDED'
      )
    ).toBe('Pago de interés')

    expect(
      classifyStatementPaymentType(
        { principalApplied: 200000, interestApplied: 80000, lateFeeApplied: 0 },
        'OPEN_ENDED'
      )
    ).toBe('Capital + interés')

    expect(
      classifyStatementPaymentType(
        { principalApplied: 200000, interestApplied: 50000, lateFeeApplied: 0 },
        'DECLINING_BALANCE'
      )
    ).toBe('Cuota')
  })

  it('limits recent movements to 5 valid payments, excludes VOIDED payments, and reports hidden count', () => {
    const payments: LoanPayment[] = Array.from({ length: 7 }, (_, idx) => ({
      id: `pay-${idx + 1}`,
      amount: 100000 + idx * 10000,
      principalApplied: 100000 + idx * 10000,
      interestApplied: 0,
      lateFeeApplied: 0,
      paidAt: `2026-11-0${idx + 1}`,
      receiptPath: null,
      notes: null,
      status: 'APPLIED',
      voidedAt: null,
      voidReason: null,
    }))

    payments.push({
      id: 'pay-voided',
      amount: 999000,
      principalApplied: 999000,
      interestApplied: 0,
      lateFeeApplied: 0,
      paidAt: '2026-11-26',
      receiptPath: null,
      notes: null,
      status: 'VOIDED',
      voidedAt: '2026-11-26T12:00:00.000Z',
      voidReason: 'Error de digitación',
    })

    const loan = buildEnrichedLoan({ payments })
    const data = buildLoanStatementData(
      loan,
      new Date('2026-12-13T18:00:00.000Z')
    )

    expect(data.recentMovements).toHaveLength(5)
    expect(data.recentMovements[0].id).toBe('pay-7')
    expect(data.recentMovements[4].id).toBe('pay-3')
    expect(data.hiddenMovementsCount).toBe(2)
    expect(data.recentMovements.some((item) => item.id === 'pay-voided')).toBe(
      false
    )
  })
})

describe('LoanStatementCard', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders OPEN_ENDED interest breakdown without a progress bar', () => {
    const loan = buildEnrichedLoan(
      {
        interestModel: 'OPEN_ENDED',
        interestRate: 8,
        principalAmount: 1000000,
        totalPrincipalDue: 1000000,
        totalInterestDue: 200000,
        paidPrincipal: 500000,
        paidInterest: 160000,
        installments: [],
        monthlyBillingDay: 20,
        nextInterestDueDate: '2026-12-20',
        payments: [
          {
            id: 'pay-int-1',
            amount: 80000,
            principalApplied: 0,
            interestApplied: 80000,
            lateFeeApplied: 0,
            paidAt: '2026-10-20',
            receiptPath: null,
            notes: null,
            status: 'APPLIED',
            voidedAt: null,
            voidReason: null,
          },
          {
            id: 'pay-mix-2',
            amount: 580000,
            principalApplied: 500000,
            interestApplied: 80000,
            lateFeeApplied: 0,
            paidAt: '2026-11-20',
            receiptPath: null,
            notes: null,
            status: 'APPLIED',
            voidedAt: null,
            voidReason: null,
          },
        ],
      },
      {
        isViaIntermediary: true,
        guarantorContact: {
          id: 'guarantor-1',
          name: 'Carlos Ruiz',
          phone: '+573009998877',
        },
      }
    )

    render(
      <LoanStatementCard
        loan={loan}
        generatedAt={new Date('2026-12-13T20:00:00.000Z')}
      />
    )

    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Laura Gómez')).toBeTruthy()
    expect(screen.getByText('Intermediario: Carlos Ruiz')).toBeTruthy()
    expect(screen.getByText('Sin plazo fijo')).toBeTruthy()
    expect(screen.getByText('8% mensual')).toBeTruthy()
    expect(screen.getByText('Saldo pendiente total')).toBeTruthy()
    expect(screen.getByText(normalizeText(formatCurrency(540000)))).toBeTruthy()
    expect(screen.getByText('Capital vivo')).toBeTruthy()
    expect(screen.getByText('Intereses pendientes')).toBeTruthy()
    expect(screen.getByText('Ganancia cobrada')).toBeTruthy()
    expect(screen.getByText('Próximo interés')).toBeTruthy()
    expect(
      screen.getByText(normalizeText(formatIsoDateDisplay('2026-12-20')))
    ).toBeTruthy()
    expect(screen.getByText('Con saldo pendiente')).toBeTruthy()
  })

  it('renders standard loan summary with progress bar and hidden movement indicator', () => {
    const payments: LoanPayment[] = Array.from({ length: 6 }, (_, idx) => ({
      id: `pay-${idx + 1}`,
      amount: 100000,
      principalApplied: 100000,
      interestApplied: 0,
      lateFeeApplied: 0,
      paidAt: `2026-11-1${idx}`,
      receiptPath: null,
      notes: null,
      status: 'APPLIED',
      voidedAt: null,
      voidReason: null,
    }))

    const loan = buildEnrichedLoan({
      interestModel: 'NO_INTEREST',
      interestRate: 0,
      principalAmount: 1000000,
      totalPrincipalDue: 1000000,
      totalInterestDue: 0,
      paidPrincipal: 600000,
      paidInterest: 0,
      installments: [
        {
          installmentNumber: 1,
          dueDate: '2026-11-15',
          principalDue: 500000,
          interestDue: 0,
          lateFeeDue: 0,
          paidAmount: 500000,
          status: 'PAID',
        },
        {
          installmentNumber: 2,
          dueDate: '2026-12-15',
          principalDue: 500000,
          interestDue: 0,
          lateFeeDue: 0,
          paidAmount: 100000,
          status: 'PARTIAL',
        },
      ],
      payments,
    })

    render(
      <LoanStatementCard
        loan={loan}
        generatedAt={new Date('2026-11-27T15:00:00.000Z')}
      />
    )

    const progress = screen.getByRole('progressbar')
    expect(progress.getAttribute('aria-valuenow')).toBe('60')
    expect(screen.getByText('Monto inicial')).toBeTruthy()
    expect(screen.getByText('Total abonado')).toBeTruthy()
    expect(screen.getByText('Saldo pendiente')).toBeTruthy()
    expect(screen.getByText('1 de 2 cuotas pagadas')).toBeTruthy()
    expect(screen.getByText('+ 1 movimiento anterior')).toBeTruthy()
    expect(screen.getByText('Al día')).toBeTruthy()
  })

  it('shows Saldado status badge when loan is fully paid', () => {
    const loan = buildEnrichedLoan({
      status: 'PAID',
      paidPrincipal: 1000000,
      installments: [
        {
          installmentNumber: 1,
          dueDate: '2026-12-10',
          principalDue: 1000000,
          interestDue: 0,
          lateFeeDue: 0,
          paidAmount: 1000000,
          status: 'PAID',
        },
      ],
    })

    render(<LoanStatementCard loan={loan} />)

    expect(screen.getByText('Saldado')).toBeTruthy()
  })
})

describe('ShareStatementButton', () => {
  const originalShare = navigator.share
  const originalCanShare = navigator.canShare
  const originalClipboard = navigator.clipboard
  const originalClipboardItem = globalThis.ClipboardItem
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL

  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/statement-png')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    cleanup()
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: originalCanShare,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(globalThis, 'ClipboardItem', {
      value: originalClipboardItem,
      configurable: true,
      writable: true,
    })
    URL.createObjectURL = originalCreateObjectURL
    URL.revokeObjectURL = originalRevokeObjectURL
  })

  it('opens the statement modal and shares a files-only PNG payload via Web Share API', async () => {
    const user = userEvent.setup()
    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' })
    mocks.toBlob.mockResolvedValueOnce(fakeBlob)

    const shareMock = vi.fn().mockResolvedValue(undefined)
    const canShareMock = vi.fn().mockReturnValue(true)
    const onShared = vi.fn()

    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: canShareMock,
      configurable: true,
      writable: true,
    })

    const loan = buildEnrichedLoan()
    render(<ShareStatementButton loan={loan} onShared={onShared} />)

    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Copiar imagen' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Estado de cuenta' }))

    expect(
      await screen.findByRole('button', { name: 'Copiar imagen' })
    ).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Compartir' }))

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledTimes(1)
    })

    expect(mocks.toBlob).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        pixelRatio: 3,
        backgroundColor: '#ffffff',
        width: 390,
      })
    )

    const shareArg = shareMock.mock.calls[0][0] as ShareData
    expect(Object.keys(shareArg)).toEqual(['files'])
    expect(shareArg.title).toBeUndefined()
    expect(shareArg.text).toBeUndefined()
    expect(shareArg.files).toHaveLength(1)
    expect(shareArg.files?.[0]).toBeInstanceOf(File)
    expect(shareArg.files?.[0]?.name).toMatch(
      /^estado-cuenta-laura-gomez-\d{4}-\d{2}-\d{2}\.png$/
    )
    expect(shareArg.files?.[0]?.type).toBe('image/png')

    expect(mocks.triggerSafeFileDownload).not.toHaveBeenCalled()
    expect(onShared).toHaveBeenCalledWith('share')
  })

  it('copies a single image/png ClipboardItem from the statement modal', async () => {
    const user = userEvent.setup()
    const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' })
    mocks.toBlob.mockResolvedValueOnce(fakeBlob)

    const writeMock = vi.fn().mockResolvedValue(undefined)
    const onShared = vi.fn()

    class MockClipboardItem {
      readonly items: Record<string, Blob | Promise<Blob>>
      constructor(items: Record<string, Blob | Promise<Blob>>) {
        this.items = items
      }
    }

    Object.defineProperty(navigator, 'clipboard', {
      value: { write: writeMock },
      configurable: true,
      writable: true,
    })
    Object.defineProperty(globalThis, 'ClipboardItem', {
      value: MockClipboardItem,
      configurable: true,
      writable: true,
    })

    render(
      <ShareStatementButton loan={buildEnrichedLoan()} onShared={onShared} />
    )

    await user.click(screen.getByRole('button', { name: 'Estado de cuenta' }))
    await user.click(
      await screen.findByRole('button', { name: 'Copiar imagen' })
    )

    await waitFor(() => {
      expect(writeMock).toHaveBeenCalledTimes(1)
    })

    const clipboardItems = writeMock.mock.calls[0][0] as MockClipboardItem[]
    expect(clipboardItems).toHaveLength(1)
    expect(Object.keys(clipboardItems[0].items)).toEqual(['image/png'])
    await expect(clipboardItems[0].items['image/png']).resolves.toBe(fakeBlob)

    expect(mocks.triggerSafeFileDownload).not.toHaveBeenCalled()
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Estado de cuenta copiado. Ya puedes pegarlo en WhatsApp.'
    )
    expect(onShared).toHaveBeenCalledWith('copy')
  })

  it('silently ignores AbortError when user cancels native share menu', async () => {
    const user = userEvent.setup()
    mocks.toBlob.mockResolvedValueOnce(new Blob(['png'], { type: 'image/png' }))

    const abortError = new DOMException('User cancelled', 'AbortError')
    const shareMock = vi.fn().mockRejectedValue(abortError)
    const canShareMock = vi.fn().mockReturnValue(true)
    const onShared = vi.fn()

    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: canShareMock,
      configurable: true,
      writable: true,
    })

    render(
      <ShareStatementButton loan={buildEnrichedLoan()} onShared={onShared} />
    )

    await user.click(screen.getByRole('button', { name: 'Estado de cuenta' }))
    await user.click(await screen.findByRole('button', { name: 'Compartir' }))

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledTimes(1)
    })

    expect(mocks.triggerSafeFileDownload).not.toHaveBeenCalled()
    expect(mocks.toastError).not.toHaveBeenCalled()
    expect(onShared).not.toHaveBeenCalled()
  })

  it('falls back to safe PNG download and shows toast when Web Share for files is unavailable', async () => {
    const user = userEvent.setup()
    mocks.toBlob.mockResolvedValueOnce(new Blob(['png'], { type: 'image/png' }))
    const onShared = vi.fn()

    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: undefined,
      configurable: true,
      writable: true,
    })

    render(
      <ShareStatementButton
        loan={buildEnrichedLoan()}
        label="Ver estado"
        onShared={onShared}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Ver estado' }))
    await user.click(await screen.findByRole('button', { name: 'Compartir' }))

    await waitFor(() => {
      expect(mocks.triggerSafeFileDownload).toHaveBeenCalledTimes(1)
    })

    expect(mocks.triggerSafeFileDownload).toHaveBeenCalledWith(
      'blob:http://localhost/statement-png',
      expect.stringMatching(
        /^estado-cuenta-laura-gomez-\d{4}-\d{2}-\d{2}\.png$/
      )
    )
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'Estado de cuenta descargado como imagen PNG.'
    )
    expect(onShared).toHaveBeenCalledWith('download')
  })

  it('shows Spanish error toast when image capture returns null', async () => {
    const user = userEvent.setup()
    mocks.toBlob.mockResolvedValueOnce(null)
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})

    render(<ShareStatementButton loan={buildEnrichedLoan()} />)

    await user.click(screen.getByRole('button', { name: 'Estado de cuenta' }))
    await user.click(await screen.findByRole('button', { name: 'Compartir' }))

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        'No se pudo generar la imagen del estado de cuenta. Intenta de nuevo.'
      )
    })

    consoleErrorSpy.mockRestore()
  })
})
