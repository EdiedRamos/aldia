import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'

import type { Contact } from '@/features/contacts/domain/contact.entity'
import type { IContactRepository } from '@/features/contacts/domain/contact.repository'
import { firestoreContactRepository } from '@/features/contacts/infrastructure/firestore-contact.repository'
import { contactsTag, userTag } from '@/shared/cache/cache-tags'

export async function getCachedContactsByUserId(
  userId: string
): Promise<Contact[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag(userTag(userId), contactsTag(userId))

  return firestoreContactRepository.findByUserId(userId)
}

export async function getCachedActiveContactsByUserId(
  userId: string
): Promise<Contact[]> {
  const contacts = await getCachedContactsByUserId(userId)
  return contacts.filter((contact) => contact.status === 'ACTIVE')
}

export const cachedContactRepository: IContactRepository = {
  findByUserId: getCachedContactsByUserId,
  findActiveByUserId: getCachedActiveContactsByUserId,
  findById: (contactId, userId) =>
    firestoreContactRepository.findById(contactId, userId),
  findActiveByPhone: (userId, normalizedPhone) =>
    firestoreContactRepository.findActiveByPhone(userId, normalizedPhone),
  findActiveByGuarantorId: (userId, guarantorContactId) =>
    firestoreContactRepository.findActiveByGuarantorId(
      userId,
      guarantorContactId
    ),
  create: (contactData) => firestoreContactRepository.create(contactData),
  update: (contactId, userId, data) =>
    firestoreContactRepository.update(contactId, userId, data),
}
