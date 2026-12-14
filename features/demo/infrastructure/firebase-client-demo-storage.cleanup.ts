import {
  deleteObject,
  listAll,
  ref,
  type StorageReference,
} from 'firebase/storage'

import {
  buildDemoUserStoragePrefixes,
  type DemoStorageCleanupResult,
  type IClientDemoStorageCleanup,
} from '@/features/demo/domain/demo-seed.types'
import { auth, storage } from '@/lib/firebase'

async function deleteFolderRecursively(
  folderRef: StorageReference
): Promise<number> {
  const result = await listAll(folderRef)

  await Promise.all(
    result.items.map((itemRef) =>
      deleteObject(itemRef).catch((error) => {
        const code = (error as { code?: string })?.code
        if (code !== 'storage/object-not-found') {
          throw error
        }
      })
    )
  )

  const nestedCounts = await Promise.all(
    result.prefixes.map((prefixRef) => deleteFolderRecursively(prefixRef))
  )

  return (
    result.items.length + nestedCounts.reduce((sum, count) => sum + count, 0)
  )
}

/**
 * Client-side Firebase Storage cleanup executed when exiting Demo Mode,
 * before deleting the anonymous Firebase Auth user.
 * Recursively lists and deletes every file under all deterministic `{root}/{uid}/`
 * prefixes owned by the current anonymous user.
 */
export class FirebaseClientDemoStorageCleanup implements IClientDemoStorageCleanup {
  async deleteCurrentUserStorageFiles(): Promise<DemoStorageCleanupResult> {
    const currentUser = auth.currentUser
    if (!currentUser?.uid || !currentUser.isAnonymous) {
      return { deletedFiles: 0 }
    }

    const prefixes = buildDemoUserStoragePrefixes(currentUser.uid)
    let deletedFiles = 0

    for (const prefix of prefixes) {
      try {
        const folderPath = prefix.replace(/\/+$/, '')
        deletedFiles += await deleteFolderRecursively(ref(storage, folderPath))
      } catch (error) {
        const code = (error as { code?: string })?.code
        if (code === 'storage/object-not-found') {
          continue
        }
        console.error(
          `[FirebaseClientDemoStorageCleanup] Failed to clean storage prefix "${prefix}":`,
          error
        )
      }
    }

    return { deletedFiles }
  }
}

export const firebaseClientDemoStorageCleanup =
  new FirebaseClientDemoStorageCleanup()
