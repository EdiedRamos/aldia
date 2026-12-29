import 'server-only'

import { cachedContactRepository } from '@/features/contacts/infrastructure/cached-contact.queries'
import { getDashboardOverviewUseCase } from '@/features/dashboard/application/get-dashboard-overview.use-case'
import type { DashboardOverview } from '@/features/dashboard/domain/dashboard.types'
import {
  cachedLoanRepository,
  cachedLoanSettingsRepository,
} from '@/features/loans/infrastructure/cached-loan.queries'
import { cachedServiceRepository } from '@/features/services/infrastructure/cached-service.queries'

export interface GetDashboardOverviewOptions {
  month?: number
  year?: number
  referenceDate?: Date | string
}

/**
 * Composition root for the `dashboard` feature.
 * Binds application use cases to cached read repositories backed by Firestore.
 */
export const dashboardContainer = {
  getDashboardOverview(
    userId: string,
    options: GetDashboardOverviewOptions = {}
  ): Promise<DashboardOverview> {
    return getDashboardOverviewUseCase(userId, {
      serviceRepository: cachedServiceRepository,
      loanRepository: cachedLoanRepository,
      contactRepository: cachedContactRepository,
      loanSettingsRepository: cachedLoanSettingsRepository,
      month: options.month,
      year: options.year,
      referenceDate: options.referenceDate,
    })
  },
}
