import { describe, expect, it, vi } from 'vitest'

import { buildUpcomingEventsRadar } from '@/features/dashboard/domain/calendar-aggregator'
import { CleanupExpiredDemoUseCase } from '@/features/demo/application/cleanup-expired-demo.use-case'
import { PurgeDemoUserWorkspaceUseCase } from '@/features/demo/application/purge-demo-user-workspace.use-case'
import { SeedDemoWorkspaceUseCase } from '@/features/demo/application/SeedDemoWorkspaceUseCase'
import { isExpiredAnonymousAuthUser } from '@/features/demo/domain/demo-cleanup.policy'
import { buildDemoWorkspaceSeedBundle } from '@/features/demo/domain/demo-seed.builder'
import {
  buildDemoUserStoragePrefixes,
  DEMO_CLEANUP_BATCH_LIMIT,
  DEMO_CLEANUP_MAX_USERS,
  DEMO_TTL_MS,
  type IDemoCleanupRepository,
  type IDemoWorkspaceRepository,
} from '@/features/demo/domain/demo-seed.types'
import { getLoanTotals, type Loan } from '@/features/loans/domain/loan.entity'
import { evaluateLoanEffectiveStatus } from '@/features/loans/domain/loan-schedule.calculator'
import {
  evaluateServiceStatus,
  type Service,
  type ServicePayment,
} from '@/features/services/domain/service.entity'

function toDomainLoan(
  record: ReturnType<typeof buildDemoWorkspaceSeedBundle>['loans'][number]
): Loan {
  return {
    ...record,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

function toDomainService(
  record: ReturnType<typeof buildDemoWorkspaceSeedBundle>['services'][number]
): Service {
  return {
    id: record.id,
    userId: record.userId,
    name: record.name,
    billingDay: record.billingDay,
    startPeriod: record.startPeriod,
    paymentUrl: record.paymentUrl ?? undefined,
    referenceCode: record.referenceCode ?? undefined,
    status: record.status,
    createdAt: new Date().toISOString(),
  }
}

function toDomainServicePayment(
  record: ReturnType<
    typeof buildDemoWorkspaceSeedBundle
  >['servicePayments'][number]
): ServicePayment {
  return {
    id: record.id,
    userId: record.userId,
    serviceId: record.serviceId,
    period: record.period,
    paidAt: record.paidAt,
    receiptUrl: record.receiptUrl,
    receiptType: record.receiptType,
    receiptPath: record.receiptPath,
    status: record.status,
    voidedAt: record.voidedAt,
    voidReason: record.voidReason,
  }
}

describe('features/demo seed builder and use cases', () => {
  it('builds 3 COP loans (partial, upcoming, paid) and 4 recurring services anchored to todayBogota with 24h TTL', () => {
    // 2026-06-15 10:00 America/Bogota == 15:00 UTC
    const now = new Date('2026-06-15T15:00:00.000Z')
    const bundle = buildDemoWorkspaceSeedBundle('anon-uid-1', now)

    expect(bundle.userId).toBe('anon-uid-1')
    expect(bundle.expiresAt.getTime()).toBe(now.getTime() + DEMO_TTL_MS)
    expect(bundle.contacts).toHaveLength(3)
    expect(bundle.loans).toHaveLength(3)
    expect(bundle.services).toHaveLength(4)

    // Every generated record carries isDemo: true and exact 24h expiresAt
    for (const doc of [
      ...bundle.contacts,
      ...bundle.loans,
      ...bundle.services,
      ...bundle.servicePayments,
    ]) {
      expect(doc.userId).toBe('anon-uid-1')
      expect(doc.isDemo).toBe(true)
      expect(doc.expiresAt.getTime()).toBe(now.getTime() + DEMO_TTL_MS)
    }

    // Loan 1: partial payments with remaining balance
    const partialLoan = toDomainLoan(bundle.loans[0])
    const partialTotals = getLoanTotals(partialLoan)
    expect(partialLoan.status).toBe('ACTIVE')
    expect(partialLoan.payments.length).toBeGreaterThanOrEqual(2)
    expect(partialTotals.totalPaid).toBeGreaterThan(0)
    expect(partialTotals.remainingTotal).toBeGreaterThan(0)
    expect(
      partialLoan.installments.some((inst) => inst.status === 'PARTIAL')
    ).toBe(true)

    // Loan 2: upcoming due in 3 days
    const upcomingLoan = toDomainLoan(bundle.loans[1])
    const upcomingEval = evaluateLoanEffectiveStatus(upcomingLoan, now)
    expect(upcomingLoan.status).toBe('ACTIVE')
    expect(upcomingEval.isOverdue).toBe(false)
    expect(upcomingLoan.installments[0].dueDate).toBe('2026-06-18')

    // Loan 3: 100% paid
    const paidLoan = toDomainLoan(bundle.loans[2])
    const paidTotals = getLoanTotals(paidLoan)
    expect(paidLoan.status).toBe('PAID')
    expect(paidTotals.remainingTotal).toBe(0)
    expect(paidTotals.progressPercent).toBe(100)

    // Services: UP_TO_DATE, due in 2 days (PENDING), PENDING for month
    const domainServices = bundle.services.map(toDomainService)
    const domainPayments = bundle.servicePayments.map(toDomainServicePayment)

    const statuses = domainServices.map((svc) => ({
      name: svc.name,
      billingDay: svc.billingDay,
      eval: evaluateServiceStatus(svc, domainPayments, now),
    }))

    expect(statuses[0].eval.statusBadge).toBe('UP_TO_DATE')
    expect(statuses[1].eval.statusBadge).toBe('PENDING')
    expect(statuses[1].billingDay).toBe(17) // 2026-06-15 + 2 days
    expect(statuses[2].eval.statusBadge).toBe('PENDING')
    expect(statuses[3].eval.statusBadge).toBe('UP_TO_DATE')

    // Dashboard upcoming 7-day radar includes both the 2-day service and the 3-day loan
    const radar = buildUpcomingEventsRadar({
      services: domainServices,
      servicePayments: domainPayments,
      loans: bundle.loans.map(toDomainLoan),
      contacts: bundle.contacts.map((c) => ({
        ...c,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      })),
      referenceDate: now,
    })

    expect(
      radar.upcomingEvents.some(
        (event) => event.type === 'SERVICE_DUE' && event.date === '2026-06-17'
      )
    ).toBe(true)
    expect(
      radar.upcomingEvents.some(
        (event) =>
          event.type === 'LOAN_INSTALLMENT' && event.date === '2026-06-18'
      )
    ).toBe(true)
  })

  it('handles month/year boundary dates (Dec 30 Bogota) without generating overdue services', () => {
    // 2026-12-30 22:00 America/Bogota == 2026-12-31 03:00 UTC
    const now = new Date('2026-12-31T03:00:00.000Z')
    const bundle = buildDemoWorkspaceSeedBundle('anon-nye', now)
    const domainServices = bundle.services.map(toDomainService)
    const domainPayments = bundle.servicePayments.map(toDomainServicePayment)

    for (const svc of domainServices) {
      const evaluated = evaluateServiceStatus(svc, domainPayments, now)
      expect(evaluated.statusBadge).not.toBe('OVERDUE')
    }

    const radar = buildUpcomingEventsRadar({
      services: domainServices,
      servicePayments: domainPayments,
      loans: bundle.loans.map(toDomainLoan),
      contacts: bundle.contacts.map((c) => ({
        ...c,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      })),
      referenceDate: now,
    })

    // Service due in 2 days lands cleanly on 2027-01-01
    expect(
      radar.upcomingEvents.some(
        (event) => event.type === 'SERVICE_DUE' && event.date === '2027-01-01'
      )
    ).toBe(true)
  })

  it('SeedDemoWorkspaceUseCase seeds once via batch when user has no records and skips when already seeded', async () => {
    const repo: IDemoWorkspaceRepository = {
      hasWorkspaceRecords: vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true),
      seedWorkspaceBatch: vi.fn().mockResolvedValue(undefined),
    }

    const useCase = new SeedDemoWorkspaceUseCase({
      demoWorkspaceRepository: repo,
    })

    const firstResult = await useCase.execute({ userId: 'anon-1' })
    expect(firstResult.seeded).toBe(true)
    expect(firstResult.contactsCreated).toBe(3)
    expect(firstResult.loansCreated).toBe(3)
    expect(firstResult.servicesCreated).toBe(4)
    expect(repo.seedWorkspaceBatch).toHaveBeenCalledTimes(1)

    const secondResult = await useCase.execute({ userId: 'anon-1' })
    expect(secondResult.seeded).toBe(false)
    expect(repo.seedWorkspaceBatch).toHaveBeenCalledTimes(1)
  })

  it('CleanupExpiredDemoUseCase clamps batch limit and maxUsers and delegates cleanup', async () => {
    const cleanupRepo: IDemoCleanupRepository = {
      purgeDemoUserWorkspace: vi.fn(),
      deleteAnonymousAuthUser: vi.fn(),
      cleanupExpiredDemoData: vi.fn().mockResolvedValue({
        demoUsersCleaned: 2,
        deletedDocuments: 18,
        deletedUsers: 2,
        storageFilesCleaned: 4,
        errors: 0,
      }),
    }

    const useCase = new CleanupExpiredDemoUseCase({
      demoCleanupRepository: cleanupRepo,
    })
    const now = new Date('2026-06-16T15:00:00.000Z')

    const summary = await useCase.execute({ now, limit: 999 })

    expect(cleanupRepo.cleanupExpiredDemoData).toHaveBeenCalledWith({
      now,
      limit: DEMO_CLEANUP_BATCH_LIMIT,
      maxUsers: DEMO_CLEANUP_MAX_USERS,
    })
    expect(summary).toEqual({
      demoUsersCleaned: 2,
      deletedDocuments: 18,
      deletedUsers: 2,
      storageFilesCleaned: 4,
      errors: 0,
    })
  })

  it('buildDemoUserStoragePrefixes returns deterministic trailing-slash prefixes and rejects unsafe UIDs', () => {
    expect(buildDemoUserStoragePrefixes('anon-123')).toEqual([
      'receipts/anon-123/',
      'loans/anon-123/',
      'contacts/anon-123/',
    ])
    expect(buildDemoUserStoragePrefixes('')).toEqual([])
    expect(buildDemoUserStoragePrefixes('../evil')).toEqual([])
    expect(buildDemoUserStoragePrefixes('uid/nested')).toEqual([])
  })

  it('isExpiredAnonymousAuthUser matches only anonymous accounts older than 24h and never real accounts', () => {
    const now = new Date('2026-06-16T15:00:00.000Z')

    // Expired anonymous user (25h ago) -> true
    expect(
      isExpiredAnonymousAuthUser(
        {
          uid: 'anon-expired',
          providerData: [],
          metadata: { creationTime: 'Mon, 15 Jun 2026 14:00:00 GMT' },
        },
        now
      )
    ).toBe(true)

    // Fresh anonymous user (10h ago) -> false
    expect(
      isExpiredAnonymousAuthUser(
        {
          uid: 'anon-fresh',
          providerData: [],
          metadata: { creationTime: 'Tue, 16 Jun 2026 05:00:00 GMT' },
        },
        now
      )
    ).toBe(false)

    // Real Google user (> 24h ago) -> false
    expect(
      isExpiredAnonymousAuthUser(
        {
          uid: 'google-user',
          email: 'owner@example.com',
          providerData: [{ providerId: 'google.com' }],
          metadata: { creationTime: 'Sun, 14 Jun 2026 10:00:00 GMT' },
        },
        now
      )
    ).toBe(false)
  })

  it('PurgeDemoUserWorkspaceUseCase deletes all user docs and storage files and optionally deletes anonymous auth user', async () => {
    const cleanupRepo: IDemoCleanupRepository = {
      purgeDemoUserWorkspace: vi
        .fn()
        .mockResolvedValue({ deletedDocuments: 19, storageFilesCleaned: 3 }),
      deleteAnonymousAuthUser: vi.fn().mockResolvedValue({ deleted: true }),
      cleanupExpiredDemoData: vi.fn(),
    }

    const useCase = new PurgeDemoUserWorkspaceUseCase({
      demoCleanupRepository: cleanupRepo,
    })

    const result = await useCase.execute({
      userId: 'anon-exit-1',
      deleteAuthAccount: true,
    })

    expect(cleanupRepo.purgeDemoUserWorkspace).toHaveBeenCalledWith(
      'anon-exit-1'
    )
    expect(cleanupRepo.deleteAnonymousAuthUser).toHaveBeenCalledWith(
      'anon-exit-1'
    )
    expect(result).toEqual({
      deletedDocuments: 19,
      storageFilesCleaned: 3,
      authUserDeleted: true,
    })
  })
})
