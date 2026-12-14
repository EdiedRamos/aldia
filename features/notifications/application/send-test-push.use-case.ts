import { hashPushEndpoint } from '@/features/notifications/application/hash-endpoint'
import {
  NotificationDomainError,
  type PushNotificationPayload,
} from '@/features/notifications/domain/push-subscription.entity'
import type {
  PushSubscriptionRepository,
  WebPushGateway,
} from '@/features/notifications/domain/push-subscription.ports'
import {
  sendTestPushInputSchema,
  type SendTestPushPayload,
} from '@/features/notifications/domain/push-subscription.schemas'

export interface SendTestPushInput extends SendTestPushPayload {
  userId: string
}

export interface SendTestPushDependencies {
  pushSubscriptionRepository: PushSubscriptionRepository
  webPushGateway: WebPushGateway
}

export interface SendTestPushResult {
  sent: number
  failed: number
  expired: number
}

const TEST_NOTIFICATION_PAYLOAD: PushNotificationPayload = {
  title: 'Alertas activas en aldia',
  body: '¡Todo listo! Recibirás recordatorios oportunos de tus servicios y pagos.',
  url: '/servicios',
  tag: 'aldia-test-notification',
}

export async function sendTestPushUseCase(
  rawInput: SendTestPushInput,
  deps: SendTestPushDependencies
): Promise<SendTestPushResult> {
  const parsed = sendTestPushInputSchema.parse({
    endpoint: rawInput.endpoint,
  })

  const userSubscriptions = await deps.pushSubscriptionRepository.listByUserId(
    rawInput.userId
  )

  const scopedId = parsed.endpoint
    ? hashPushEndpoint(parsed.endpoint, rawInput.userId)
    : null
  const legacyId = parsed.endpoint ? hashPushEndpoint(parsed.endpoint) : null

  const targets = parsed.endpoint
    ? userSubscriptions.filter(
        (record) =>
          record.id === scopedId ||
          record.id === legacyId ||
          record.endpoint.trim() === parsed.endpoint
      )
    : userSubscriptions

  if (targets.length === 0) {
    throw new NotificationDomainError(
      'SUBSCRIPTION_NOT_FOUND',
      `No push subscription found for user ${rawInput.userId}`,
      'No hay ninguna suscripción push activa para este dispositivo.'
    )
  }

  let sent = 0
  let failed = 0
  let expired = 0

  for (const subscription of targets) {
    const result = await deps.webPushGateway.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      TEST_NOTIFICATION_PAYLOAD
    )

    if (result.ok) {
      sent += 1
    } else if (result.expired) {
      expired += 1
      await deps.pushSubscriptionRepository.deleteById(subscription.id)
    } else {
      failed += 1
    }
  }

  return { sent, failed, expired }
}
