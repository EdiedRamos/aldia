import 'server-only'
import { Timestamp, type DocumentData } from 'firebase-admin/firestore'

import type { PushSubscriptionRecord } from '@/features/notifications/domain/push-subscription.entity'
import type { PushSubscriptionRepository } from '@/features/notifications/domain/push-subscription.ports'
import { getAdminDb } from '@/lib/firebase-admin'

const PUSH_SUBSCRIPTIONS_COLLECTION = 'push_subscriptions'

function toIsoDateString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString()
  }

  if (value instanceof Date) {
    return value.toISOString()
  }

  if (typeof value === 'string') {
    return value
  }

  return new Date().toISOString()
}

function toTimestamp(isoString: string): Timestamp {
  const parsed = new Date(isoString)
  return Number.isNaN(parsed.getTime())
    ? Timestamp.now()
    : Timestamp.fromDate(parsed)
}

function mapDocToPushSubscriptionRecord(
  id: string,
  data: DocumentData
): PushSubscriptionRecord {
  const keys =
    data.keys && typeof data.keys === 'object'
      ? (data.keys as Record<string, unknown>)
      : {}

  return {
    id,
    userId: String(data.userId ?? ''),
    endpoint: String(data.endpoint ?? ''),
    keys: {
      p256dh: String(keys.p256dh ?? ''),
      auth: String(keys.auth ?? ''),
    },
    ...(typeof data.userAgent === 'string' && data.userAgent.trim()
      ? { userAgent: data.userAgent }
      : {}),
    createdAt: toIsoDateString(data.createdAt),
    updatedAt: toIsoDateString(data.updatedAt),
  }
}

export class FirestorePushSubscriptionRepository implements PushSubscriptionRepository {
  async save(record: PushSubscriptionRecord): Promise<void> {
    await getAdminDb()
      .collection(PUSH_SUBSCRIPTIONS_COLLECTION)
      .doc(record.id)
      .set({
        userId: record.userId,
        endpoint: record.endpoint,
        keys: {
          p256dh: record.keys.p256dh,
          auth: record.keys.auth,
        },
        userAgent: record.userAgent ?? null,
        createdAt: toTimestamp(record.createdAt),
        updatedAt: toTimestamp(record.updatedAt),
      })
  }

  async deleteById(id: string): Promise<void> {
    await getAdminDb()
      .collection(PUSH_SUBSCRIPTIONS_COLLECTION)
      .doc(id)
      .delete()
  }

  async listByUserId(userId: string): Promise<PushSubscriptionRecord[]> {
    const snapshot = await getAdminDb()
      .collection(PUSH_SUBSCRIPTIONS_COLLECTION)
      .where('userId', '==', userId)
      .get()

    return snapshot.docs.map((doc) =>
      mapDocToPushSubscriptionRecord(doc.id, doc.data())
    )
  }

  async listAll(): Promise<PushSubscriptionRecord[]> {
    const snapshot = await getAdminDb()
      .collection(PUSH_SUBSCRIPTIONS_COLLECTION)
      .get()

    return snapshot.docs.map((doc) =>
      mapDocToPushSubscriptionRecord(doc.id, doc.data())
    )
  }
}

export const firestorePushSubscriptionRepository =
  new FirestorePushSubscriptionRepository()
