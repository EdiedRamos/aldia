import 'server-only'

import {
  sendDueServicePushRemindersUseCase,
  type SendDueServicePushRemindersResult,
} from '@/features/notifications/application/send-due-service-push-reminders.use-case'
import {
  sendTestPushUseCase,
  type SendTestPushInput,
  type SendTestPushResult,
} from '@/features/notifications/application/send-test-push.use-case'
import {
  subscribePushUseCase,
  type SubscribePushInput,
} from '@/features/notifications/application/subscribe-push.use-case'
import {
  unsubscribePushUseCase,
  type UnsubscribePushInput,
  type UnsubscribePushResult,
} from '@/features/notifications/application/unsubscribe-push.use-case'
import type { PushSubscriptionRecord } from '@/features/notifications/domain/push-subscription.entity'
import { firestoreNotificationLogRepository } from '@/features/notifications/infrastructure/firestore-notification-log.repository'
import { firestorePushSubscriptionRepository } from '@/features/notifications/infrastructure/firestore-push-subscription.repository'
import { nodeWebPushAdapter } from '@/features/notifications/infrastructure/node-web-push.adapter'
import { firestoreServiceRepository } from '@/features/services/infrastructure/firestore-service.repository'

/**
 * Composition root for the `notifications` feature.
 * Binds application use cases to concrete Firestore and web-push adapters.
 */
export const notificationsContainer = {
  subscribePush(input: SubscribePushInput): Promise<PushSubscriptionRecord> {
    return subscribePushUseCase(input, {
      pushSubscriptionRepository: firestorePushSubscriptionRepository,
    })
  },

  unsubscribePush(input: UnsubscribePushInput): Promise<UnsubscribePushResult> {
    return unsubscribePushUseCase(input, {
      pushSubscriptionRepository: firestorePushSubscriptionRepository,
    })
  },

  sendTestPush(input: SendTestPushInput): Promise<SendTestPushResult> {
    return sendTestPushUseCase(input, {
      pushSubscriptionRepository: firestorePushSubscriptionRepository,
      webPushGateway: nodeWebPushAdapter,
    })
  },

  sendDueServicePushReminders(): Promise<SendDueServicePushRemindersResult> {
    return sendDueServicePushRemindersUseCase({
      pushSubscriptionRepository: firestorePushSubscriptionRepository,
      notificationLogRepository: firestoreNotificationLogRepository,
      serviceRepository: firestoreServiceRepository,
      webPushGateway: nodeWebPushAdapter,
    })
  },
}
