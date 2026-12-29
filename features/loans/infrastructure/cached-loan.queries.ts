import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'

import type { Loan } from '@/features/loans/domain/loan.entity'
import type {
  ILoanRepository,
  ILoanSettingsRepository,
} from '@/features/loans/domain/loan.repository'
import type { WhatsAppMessageTemplates } from '@/features/loans/domain/loan-whatsapp-template'
import { firestoreLoanRepository } from '@/features/loans/infrastructure/firestore-loan.repository'
import { firestoreLoanSettingsRepository } from '@/features/loans/infrastructure/firestore-loan-settings.repository'
import {
  loansTag,
  userTag,
  whatsappTemplatesTag,
} from '@/shared/cache/cache-tags'

export async function getCachedLoansByUserId(userId: string): Promise<Loan[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag(userTag(userId), loansTag(userId))

  return firestoreLoanRepository.findByUserId(userId)
}

export async function getCachedWhatsAppTemplates(
  userId: string
): Promise<WhatsAppMessageTemplates> {
  'use cache'
  cacheLife('minutes')
  cacheTag(userTag(userId), whatsappTemplatesTag(userId))

  return firestoreLoanSettingsRepository.getWhatsAppTemplates(userId)
}

export const cachedLoanRepository: ILoanRepository = {
  findByUserId: getCachedLoansByUserId,
  findById: (loanId, userId) =>
    firestoreLoanRepository.findById(loanId, userId),
  findByContactId: (userId, contactId) =>
    firestoreLoanRepository.findByContactId(userId, contactId),
  create: (data) => firestoreLoanRepository.create(data),
  update: (loanId, userId, data) =>
    firestoreLoanRepository.update(loanId, userId, data),
}

export const cachedLoanSettingsRepository: ILoanSettingsRepository = {
  getWhatsAppTemplates: getCachedWhatsAppTemplates,
  saveWhatsAppTemplates: (userId, templates) =>
    firestoreLoanSettingsRepository.saveWhatsAppTemplates(userId, templates),
}
