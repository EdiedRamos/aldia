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

  const id = hashPushEndpoint(parsed.endpoint)
  const existingForUser = await deps.pushSubscriptionRepository.listByUserId(
    rawInput.userId
  )
  const owned = existingForUser.some((record) => record.id === id)

  if (!owned) {
    return { deleted: false }
  }

  await deps.pushSubscriptionRepository.deleteById(id)
  return { deleted: true }
}
