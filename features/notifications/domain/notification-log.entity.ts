import type { ServiceReminderTriggerType } from '@/features/notifications/domain/service-reminder.policy'

export type NotificationChannel = 'WEB_PUSH'

export type NotificationTargetType = 'SERVICE_WEB_PUSH'

export type NotificationLogStatus = 'SENT'

export interface ServiceWebPushNotificationLog {
  id: string
  userId: string
  channel: NotificationChannel
  targetType: NotificationTargetType
  serviceId: string
  period: string
  triggerType: ServiceReminderTriggerType
  status: NotificationLogStatus
  deliveredCount: number
  sentAt: string
}
