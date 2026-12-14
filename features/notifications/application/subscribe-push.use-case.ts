import { hashPushEndpoint } from '@/features/notifications/application/hash-endpoint'
import type { PushSubscriptionRecord } from '@/features/notifications/domain/push-subscription.entity'
import type { PushSubscriptionRepository } from '@/features/notifications/domain/push-subscription.ports'
import {
  subscribePushInputSchema,
  type SubscribePushPayload,
} from '@/features/notifications/domain/push-subscription.schemas'

export interface SubscribePushInput extends SubscribePushPayload {
  userId: string
  userAgent?: string
}

export interface SubscribePushDependencies {
  pushSubscriptionRepository: PushSubscriptionRepository
  now?: () => Date
}

export async function subscribePushUseCase(
  rawInput: SubscribePushInput,
  deps: SubscribePushDependencies
): Promise<PushSubscriptionRecord> {
  const parsed = subscribePushInputSchema.parse({
    endpoint: rawInput.endpoint,
    keys: rawInput.keys,
  })

  const id = hashPushEndpoint(parsed.endpoint, rawInput.userId)
  const existingForUser = await deps.pushSubscriptionRepository.listByUserId(
    rawInput.userId
  )
  const previous = existingForUser.find(
    (record) => record.id === id || record.endpoint.trim() === parsed.endpoint
  )
  const nowIso = (deps.now ? deps.now() : new Date()).toISOString()

  const record: PushSubscriptionRecord = {
    id,
    userId: rawInput.userId,
    endpoint: parsed.endpoint,
    keys: {
      p256dh: parsed.keys.p256dh,
      auth: parsed.keys.auth,
    },
    ...(rawInput.userAgent?.trim()
      ? { userAgent: rawInput.userAgent.trim() }
      : {}),
    createdAt: previous?.createdAt ?? nowIso,
    updatedAt: nowIso,
  }

  await deps.pushSubscriptionRepository.save(record)

  return record
}
