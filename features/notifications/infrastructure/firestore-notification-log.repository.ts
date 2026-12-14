import 'server-only'
import { Timestamp } from 'firebase-admin/firestore'

import type { ServiceWebPushNotificationLog } from '@/features/notifications/domain/notification-log.entity'
import type { NotificationLogRepository } from '@/features/notifications/domain/notification-log.ports'
import { getAdminDb } from '@/lib/firebase-admin'

const NOTIFICATION_LOGS_COLLECTION = 'notification_logs'

function toTimestamp(isoString: string): Timestamp {
  const parsed = new Date(isoString)
  return Number.isNaN(parsed.getTime())
    ? Timestamp.now()
    : Timestamp.fromDate(parsed)
}

export class FirestoreNotificationLogRepository implements NotificationLogRepository {
  async existsById(id: string): Promise<boolean> {
    const doc = await getAdminDb()
      .collection(NOTIFICATION_LOGS_COLLECTION)
      .doc(id)
      .get()

    return doc.exists
  }

  async save(record: ServiceWebPushNotificationLog): Promise<void> {
    await getAdminDb()
      .collection(NOTIFICATION_LOGS_COLLECTION)
      .doc(record.id)
      .set({
        userId: record.userId,
        channel: record.channel,
        targetType: record.targetType,
        serviceId: record.serviceId,
        period: record.period,
        triggerType: record.triggerType,
        status: record.status,
        deliveredCount: record.deliveredCount,
        sentAt: toTimestamp(record.sentAt),
      })
  }
}

export const firestoreNotificationLogRepository =
  new FirestoreNotificationLogRepository()
