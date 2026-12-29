'use server'

import { updateTag } from 'next/cache'
import { redirect } from 'next/navigation'

import { revokeSessionUseCase } from '@/features/auth/application/revoke-session.use-case'
import { cookieSessionManager } from '@/features/auth/infrastructure/cookie-session.manager'
import { demoContainer } from '@/features/demo/infrastructure/demo.container'
import { getCurrentUser } from '@/lib/auth'
import { userTag } from '@/shared/cache/cache-tags'

/**
 * Deletes every Firestore document belonging to the active anonymous demo user
 * (both seeded and visitor-created) before terminating the client Auth session.
 * Strictly no-ops for non-demo accounts.
 */
export async function purgeCurrentDemoDataAction(): Promise<{
  ok: boolean
  deletedDocuments: number
  storageFilesCleaned: number
}> {
  const user = await getCurrentUser()
  if (!user?.uid || !user.isDemo) {
    return { ok: false, deletedDocuments: 0, storageFilesCleaned: 0 }
  }

  try {
    const result = await demoContainer.purgeDemoUserWorkspace(user.uid, {
      deleteAuthAccount: false,
    })
    updateTag(userTag(user.uid))
    return {
      ok: true,
      deletedDocuments: result.deletedDocuments,
      storageFilesCleaned: result.storageFilesCleaned,
    }
  } catch (error) {
    console.error(
      '[purgeCurrentDemoDataAction] Failed to purge demo data:',
      error
    )
    return { ok: false, deletedDocuments: 0, storageFilesCleaned: 0 }
  }
}

/**
 * Finalizes demo exit on the server: ensures the anonymous Firebase Auth account
 * is removed even if client-side `deleteUser()` hit `auth/requires-recent-login`,
 * clears the session cookie, and redirects to `/`.
 */
export async function completeDemoLogoutAction(): Promise<void> {
  const user = await getCurrentUser()
  if (user?.uid && user.isDemo) {
    try {
      await demoContainer.deleteAnonymousDemoAuthUser(user.uid)
    } catch (error) {
      console.error(
        '[completeDemoLogoutAction] Failed to delete anonymous demo auth user:',
        error
      )
    }
  }

  await revokeSessionUseCase({
    sessionManager: cookieSessionManager,
  })
  redirect('/')
}
