import type { IClientAuthAdapter } from '@/features/auth/domain/auth.repository'

export interface ExitDemoSessionDependencies {
  cleanupDemoStorage?: () => Promise<unknown>
  purgeDemoData: () => Promise<unknown>
  clientAuth: Pick<IClientAuthAdapter, 'deleteCurrentAnonymousUser'>
  completeDemoLogout: () => Promise<void>
}

/**
 * Coordinates immediate teardown of an interactive demo session:
 * 1. Lists and deletes every Firebase Storage file under the current anonymous
 *    user's prefixes while the client Auth session is still active.
 * 2. Deletes every Firestore document (and any remaining Storage files via Admin SDK)
 *    owned by the current anonymous user.
 * 3. Deletes the anonymous Firebase Auth account via `deleteUser(auth.currentUser)`
 *    (falling back safely to `signOut` on `auth/requires-recent-login`).
 * 4. Completes server-side cleanup fallback, clears the session cookie, and redirects to `/login`.
 */
export async function exitDemoSessionUseCase({
  cleanupDemoStorage,
  purgeDemoData,
  clientAuth,
  completeDemoLogout,
}: ExitDemoSessionDependencies): Promise<void> {
  if (cleanupDemoStorage) {
    try {
      await cleanupDemoStorage()
    } catch (error) {
      console.error(
        '[exitDemoSessionUseCase] Failed to clean demo storage files:',
        error
      )
    }
  }

  try {
    await purgeDemoData()
  } catch (error) {
    console.error('[exitDemoSessionUseCase] Failed to purge demo data:', error)
  }

  try {
    await clientAuth.deleteCurrentAnonymousUser()
  } catch (error) {
    console.error(
      '[exitDemoSessionUseCase] Failed to delete client anonymous auth user:',
      error
    )
  }

  await completeDemoLogout()
}

export class ExitDemoSessionUseCase {
  constructor(private readonly deps: ExitDemoSessionDependencies) {}

  execute(): Promise<void> {
    return exitDemoSessionUseCase(this.deps)
  }
}
