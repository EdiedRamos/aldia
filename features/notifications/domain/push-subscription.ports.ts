import type {
  PushNotificationPayload,
  PushSendResult,
  PushSubscriptionRecord,
  PushSubscriptionTarget,
} from '@/features/notifications/domain/push-subscription.entity'

export interface PushSubscriptionRepository {
  save(record: PushSubscriptionRecord): Promise<void>
  deleteById(id: string): Promise<void>
  listByUserId(userId: string): Promise<PushSubscriptionRecord[]>
  listAll(): Promise<PushSubscriptionRecord[]>
}

export interface WebPushGateway {
  sendNotification(
    subscription: PushSubscriptionTarget,
    payload: PushNotificationPayload
  ): Promise<PushSendResult>
}
