import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'

import type {
  Service,
  ServicePayment,
} from '@/features/services/domain/service.entity'
import type { IServiceRepository } from '@/features/services/domain/service.repository'
import { firestoreServiceRepository } from '@/features/services/infrastructure/firestore-service.repository'
import {
  servicePaymentsTag,
  servicesTag,
  userTag,
} from '@/shared/cache/cache-tags'

export async function getCachedServicesByUserId(
  userId: string
): Promise<Service[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag(userTag(userId), servicesTag(userId))

  return firestoreServiceRepository.findByUserId(userId)
}

export async function getCachedServicePaymentsByUserId(
  userId: string
): Promise<ServicePayment[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag(userTag(userId), servicePaymentsTag(userId))

  return firestoreServiceRepository.findPaymentsByUserId(userId)
}

export const cachedServiceRepository: IServiceRepository = {
  findByUserId: getCachedServicesByUserId,
  findActiveByUserId: (userId) =>
    firestoreServiceRepository.findActiveByUserId(userId),
  findPaymentsByUserId: getCachedServicePaymentsByUserId,
  findPaymentsByServiceId: (userId, serviceId) =>
    firestoreServiceRepository.findPaymentsByServiceId(userId, serviceId),
  findById: (serviceId, userId) =>
    firestoreServiceRepository.findById(serviceId, userId),
  create: (serviceData) => firestoreServiceRepository.create(serviceData),
  update: (serviceId, userId, data) =>
    firestoreServiceRepository.update(serviceId, userId, data),
  savePayments: (payments) => firestoreServiceRepository.savePayments(payments),
  voidPayment: (data) => firestoreServiceRepository.voidPayment(data),
}
