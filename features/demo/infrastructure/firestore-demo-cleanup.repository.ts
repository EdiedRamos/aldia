import 'server-only'
import { Timestamp, type DocumentReference } from 'firebase-admin/firestore'

import type {
  DemoCleanupSummary,
  IDemoCleanupRepository,
} from '@/features/demo/domain/demo-seed.types'
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin'

const USERS_COLLECTION = 'users'
const USER_OWNED_COLLECTIONS = [
  'servicePayments',
  'services',
  'loans',
  'contacts',
] as const

export class FirestoreDemoCleanupRepository implements IDemoCleanupRepository {
  async cleanupExpiredDemoData({
    now,
    limit,
  }: {
    now: Date
    limit: number
  }): Promise<DemoCleanupSummary> {
    const db = getAdminDb()
    const cutoff = Timestamp.fromDate(now)
    const refsToDelete = new Map<string, DocumentReference>()
    const usersToDelete = new Set<string>()
    let remainingBudget = Math.max(1, limit)
    let errors = 0

    const queueRef = (ref: DocumentReference): boolean => {
      if (refsToDelete.has(ref.path)) {
        return true
      }
      if (remainingBudget <= 0) {
        return false
      }
      refsToDelete.set(ref.path, ref)
      remainingBudget -= 1
      return true
    }

    // 1. Find expired demo users and collect all of their owned documents (including
    //    any extra records created interactively during their demo session).
    const expiredUsersSnap = await db
      .collection(USERS_COLLECTION)
      .where('isDemo', '==', true)
      .where('expiresAt', '<=', cutoff)
      .limit(remainingBudget)
      .get()

    for (const userDoc of expiredUsersSnap.docs) {
      if (remainingBudget <= 0) {
        break
      }

      const uid = userDoc.id
      let fullyCollectedUserDocs = true

      for (const collectionName of USER_OWNED_COLLECTIONS) {
        if (remainingBudget <= 0) {
          fullyCollectedUserDocs = false
          break
        }

        const ownedSnap = await db
          .collection(collectionName)
          .where('userId', '==', uid)
          .limit(remainingBudget + 1)
          .get()

        if (ownedSnap.docs.length > remainingBudget) {
          fullyCollectedUserDocs = false
        }

        for (const doc of ownedSnap.docs) {
          if (!queueRef(doc.ref)) {
            fullyCollectedUserDocs = false
            break
          }
        }
      }

      if (fullyCollectedUserDocs && remainingBudget > 0) {
        const settingsSnap = await userDoc.ref
          .collection('settings')
          .limit(remainingBudget + 1)
          .get()

        if (settingsSnap.docs.length > remainingBudget) {
          fullyCollectedUserDocs = false
        }

        for (const settingDoc of settingsSnap.docs) {
          if (!queueRef(settingDoc.ref)) {
            fullyCollectedUserDocs = false
            break
          }
        }
      }

      if (fullyCollectedUserDocs && queueRef(userDoc.ref)) {
        usersToDelete.add(uid)
      }
    }

    // 2. Sweep any orphaned expired demo documents directly by `isDemo` + `expiresAt`.
    for (const collectionName of USER_OWNED_COLLECTIONS) {
      if (remainingBudget <= 0) {
        break
      }

      const expiredSnap = await db
        .collection(collectionName)
        .where('isDemo', '==', true)
        .where('expiresAt', '<=', cutoff)
        .limit(remainingBudget)
        .get()

      for (const doc of expiredSnap.docs) {
        if (!queueRef(doc.ref)) {
          break
        }
      }
    }

    // 3. Commit queued Firestore deletions in a single writeBatch (<= limit).
    let deletedDocuments = 0
    if (refsToDelete.size > 0) {
      const batch = db.batch()
      for (const ref of refsToDelete.values()) {
        batch.delete(ref)
      }
      await batch.commit()
      deletedDocuments = refsToDelete.size
    }

    // 4. Delete fully-cleaned expired anonymous users from Firebase Auth.
    let deletedUsers = 0
    if (usersToDelete.size > 0) {
      const adminAuth = getAdminAuth()
      for (const uid of usersToDelete) {
        try {
          await adminAuth.deleteUser(uid)
          deletedUsers += 1
        } catch (error) {
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code?: unknown }).code ?? '')
              : ''

          if (code === 'auth/user-not-found') {
            continue
          }

          errors += 1
          console.error(
            `[FirestoreDemoCleanupRepository] Failed to delete demo auth user ${uid}:`,
            error
          )
        }
      }
    }

    return {
      deletedDocuments,
      deletedUsers,
      errors,
    }
  }
}

export const firestoreDemoCleanupRepository =
  new FirestoreDemoCleanupRepository()
