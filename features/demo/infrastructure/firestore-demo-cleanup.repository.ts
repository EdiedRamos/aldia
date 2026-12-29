import 'server-only'
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore'

import { isExpiredAnonymousAuthUser } from '@/features/demo/domain/demo-cleanup.policy'
import {
  buildDemoUserStoragePrefixes,
  DEMO_USER_OWNED_COLLECTIONS,
  type DemoCleanupSummary,
  type IDemoCleanupRepository,
  type PurgeDemoUserResult,
} from '@/features/demo/domain/demo-seed.types'
import { getAdminAuth, getAdminDb, getAdminStorage } from '@/lib/firebase-admin'

const USERS_COLLECTION = 'users'
const SETTINGS_SUBCOLLECTION = 'settings'
const FIRESTORE_BATCH_CHUNK_SIZE = 400
const AUTH_LIST_USERS_PAGE_SIZE = 1000
const ORPHAN_COLLECTIONS = [
  'servicePayments',
  'services',
  'loans',
  'contacts',
] as const

async function commitDeletesInChunks(
  refs: DocumentReference[]
): Promise<number> {
  if (refs.length === 0) {
    return 0
  }

  const db = getAdminDb()
  let deleted = 0

  for (let i = 0; i < refs.length; i += FIRESTORE_BATCH_CHUNK_SIZE) {
    const chunk = refs.slice(i, i + FIRESTORE_BATCH_CHUNK_SIZE)
    const batch = db.batch()
    for (const ref of chunk) {
      batch.delete(ref)
    }
    await batch.commit()
    deleted += chunk.length
  }

  return deleted
}

export class FirestoreDemoCleanupRepository implements IDemoCleanupRepository {
  private getStorageBucket() {
    const bucketName =
      process.env.FIREBASE_STORAGE_BUCKET ??
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET

    return getAdminStorage().bucket(bucketName || undefined)
  }

  /**
   * Deletes every file stored under all deterministic Storage prefixes for
   * `userId` (`receipts/{userId}/`, `loans/{userId}/`, `contacts/{userId}/`).
   * Wrapped per prefix in try/catch so missing folders or transient storage
   * errors never abort Firestore/Auth cleanup.
   */
  async deleteDemoUserStorageFiles(userId: string): Promise<number> {
    const prefixes = buildDemoUserStoragePrefixes(userId)
    if (prefixes.length === 0) {
      return 0
    }

    let bucket
    try {
      bucket = this.getStorageBucket()
    } catch (error) {
      console.error(
        `[FirestoreDemoCleanupRepository] Failed to resolve storage bucket for demo user ${userId}:`,
        error
      )
      return 0
    }

    let storageFilesCleaned = 0

    for (const prefix of prefixes) {
      try {
        const [files] = await bucket.getFiles({ prefix })
        if (files.length === 0) {
          continue
        }

        await Promise.all(
          files.map((file) => file.delete({ ignoreNotFound: true }))
        )
        storageFilesCleaned += files.length
      } catch (error) {
        console.error(
          `[FirestoreDemoCleanupRepository] Failed to clean storage prefix "${prefix}" for demo user ${userId}:`,
          error
        )
      }
    }

    return storageFilesCleaned
  }

  /**
   * Queries and deletes ALL Firestore documents belonging to `userId` across
   * every business collection (`loans`, `contacts`, `services`, `servicePayments`,
   * `push_subscriptions`, `notification_logs`), plus `users/{userId}/settings/*`
   * and `users/{userId}`, and deletes all files under the user's Firebase Storage
   * prefixes, regardless of whether individual documents carry `expiresAt`.
   */
  async purgeDemoUserWorkspace(userId: string): Promise<PurgeDemoUserResult> {
    const db = getAdminDb()
    const refsToDelete = new Map<string, DocumentReference>()

    const collectionSnaps = await Promise.all(
      DEMO_USER_OWNED_COLLECTIONS.map((collectionName) =>
        db
          .collection(collectionName)
          .where('userId', '==', userId)
          .select()
          .get()
      )
    )

    for (const snap of collectionSnaps) {
      for (const doc of snap.docs) {
        refsToDelete.set(doc.ref.path, doc.ref)
      }
    }

    const userRef = db.collection(USERS_COLLECTION).doc(userId)
    const [userSnap, settingsSnap] = await Promise.all([
      userRef.get(),
      userRef.collection(SETTINGS_SUBCOLLECTION).select().get(),
    ])

    for (const settingDoc of settingsSnap.docs) {
      refsToDelete.set(settingDoc.ref.path, settingDoc.ref)
    }

    if (userSnap.exists) {
      refsToDelete.set(userRef.path, userRef)
    }

    const [deletedDocuments, storageFilesCleaned] = await Promise.all([
      commitDeletesInChunks(Array.from(refsToDelete.values())),
      this.deleteDemoUserStorageFiles(userId),
    ])

    return { deletedDocuments, storageFilesCleaned }
  }

  /**
   * Deletes an anonymous Firebase Auth user safely (verifying `providerData.length === 0`
   * so real accounts can never be deleted by demo cleanup).
   */
  async deleteAnonymousAuthUser(userId: string): Promise<{ deleted: boolean }> {
    const adminAuth = getAdminAuth()

    try {
      const record = await adminAuth.getUser(userId)
      if (record.providerData.length > 0) {
        return { deleted: false }
      }

      await adminAuth.deleteUser(userId)
      return { deleted: true }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : ''

      if (code === 'auth/user-not-found') {
        return { deleted: false }
      }

      throw error
    }
  }

  async cleanupExpiredDemoData({
    now,
    limit,
    maxUsers,
  }: {
    now: Date
    limit: number
    maxUsers: number
  }): Promise<DemoCleanupSummary> {
    const adminAuth = getAdminAuth()
    const db = getAdminDb()
    const cutoff = Timestamp.fromDate(now)

    let deletedDocuments = 0
    let storageFilesCleaned = 0
    let demoUsersCleaned = 0
    let errors = 0

    // 1. Identify expired anonymous accounts directly from Firebase Admin Auth
    //    (providerData.length === 0 && creationTime > 24h), capped to `maxUsers`.
    const expiredAnonymousUids: string[] = []
    let nextPageToken: string | undefined

    do {
      const page = await adminAuth.listUsers(
        AUTH_LIST_USERS_PAGE_SIZE,
        nextPageToken
      )

      for (const userRecord of page.users) {
        if (isExpiredAnonymousAuthUser(userRecord, now)) {
          expiredAnonymousUids.push(userRecord.uid)
          if (expiredAnonymousUids.length >= maxUsers) {
            break
          }
        }
      }

      nextPageToken =
        expiredAnonymousUids.length >= maxUsers ? undefined : page.pageToken
    } while (nextPageToken)

    // 2. For each expired anonymous user: batch-delete ALL owned Firestore docs
    //    (including visitor-created records), delete ALL Firebase Storage files
    //    under their deterministic prefixes, and delete the Firebase Auth account.
    for (const uid of expiredAnonymousUids) {
      try {
        const {
          deletedDocuments: userDocsDeleted,
          storageFilesCleaned: userStorageFilesCleaned,
        } = await this.purgeDemoUserWorkspace(uid)
        deletedDocuments += userDocsDeleted
        storageFilesCleaned += userStorageFilesCleaned

        try {
          await adminAuth.deleteUser(uid)
          demoUsersCleaned += 1
        } catch (authError) {
          const code =
            typeof authError === 'object' &&
            authError !== null &&
            'code' in authError
              ? String((authError as { code?: unknown }).code ?? '')
              : ''

          if (code !== 'auth/user-not-found') {
            throw authError
          }
        }
      } catch (error) {
        errors += 1
        console.error(
          `[FirestoreDemoCleanupRepository] Failed to clean expired demo user ${uid}:`,
          error
        )
      }
    }

    // 3. Safety sweep for any orphaned expired demo documents left in Firestore
    //    (e.g. if an anonymous Auth user was deleted manually), bounded by `limit`.
    let remainingOrphanBudget = Math.max(1, limit)
    const orphanRefs = new Map<string, DocumentReference>()

    for (const collectionName of ORPHAN_COLLECTIONS) {
      if (remainingOrphanBudget <= 0) {
        break
      }

      const expiredSnap = await db
        .collection(collectionName)
        .where('isDemo', '==', true)
        .where('expiresAt', '<=', cutoff)
        .limit(remainingOrphanBudget)
        .select()
        .get()

      for (const doc of expiredSnap.docs) {
        if (!orphanRefs.has(doc.ref.path)) {
          orphanRefs.set(doc.ref.path, doc.ref)
          remainingOrphanBudget -= 1
          if (remainingOrphanBudget <= 0) {
            break
          }
        }
      }
    }

    if (remainingOrphanBudget > 0) {
      const expiredUserDocsSnap = await db
        .collection(USERS_COLLECTION)
        .where('isDemo', '==', true)
        .where('expiresAt', '<=', cutoff)
        .limit(remainingOrphanBudget)
        .select()
        .get()

      for (const userDoc of expiredUserDocsSnap.docs) {
        if (!orphanRefs.has(userDoc.ref.path)) {
          orphanRefs.set(userDoc.ref.path, userDoc.ref)
          remainingOrphanBudget -= 1
          if (remainingOrphanBudget <= 0) {
            break
          }
        }
      }
    }

    if (orphanRefs.size > 0) {
      deletedDocuments += await commitDeletesInChunks(
        Array.from(orphanRefs.values())
      )
    }

    return {
      demoUsersCleaned,
      deletedUsers: demoUsersCleaned,
      deletedDocuments,
      storageFilesCleaned,
      errors,
    }
  }
}

export const firestoreDemoCleanupRepository =
  new FirestoreDemoCleanupRepository()
