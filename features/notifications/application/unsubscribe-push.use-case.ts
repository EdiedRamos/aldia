import { hashPushEndpoint } from '@/features/notifications/application/hash-endpoint'
import type { PushSubscriptionRepository } from '@/features/notifications/domain/push-subscription.ports'
import {
  unsubscribePushInputSchema,
  type UnsubscribePushPayload,
} from '@/features/notifications/domain/push-subscription.schemas'

export interface UnsubscribePushInput extends UnsubscribePushPayload {
  userId: string
}

export interface UnsubscribePushDependencies {
  pushSubscriptionRepository: PushSubscriptionRepository
}

export interface UnsubscribePushResult {
  deleted: boolean
}

export async function unsubscribePushUseCase(
  rawInput: UnsubscribePushInput,
  deps: UnsubscribePushDependencies
): Promise<UnsubscribePushResult> {
  const parsed = unsubscribePushInputSchema.parse({
    endpoint: rawInput.endpoint,
  })

  const scopedId = hashPushEndpoint(parsed.endpoint, rawInput.userId)
  const legacyId = hashPushEndpoint(parsed.endpoint)
  const existingForUser = await deps.pushSubscriptionRepository.listByUserId(
    rawInput.userId
  )
  const ownedMatches = existingForUser.filter(
    (record) =>
      record.id === scopedId ||
      record.id === legacyId ||
      record.endpoint.trim() === parsed.endpoint
  )

  if (ownedMatches.length === 0) {
    return { deleted: false }
  }

  for (const match of ownedMatches) {
    await deps.pushSubscriptionRepository.deleteById(match.id)
  }
  return { deleted: true }
}
