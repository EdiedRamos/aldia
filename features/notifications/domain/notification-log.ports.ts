import type { ServiceWebPushNotificationLog } from '@/features/notifications/domain/notification-log.entity'

export interface NotificationLogRepository {
  existsById(id: string): Promise<boolean>
  save(record: ServiceWebPushNotificationLog): Promise<void>
}
