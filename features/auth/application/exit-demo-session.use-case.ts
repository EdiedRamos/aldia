import type { IClientAuthAdapter } from '@/features/auth/domain/auth.repository'

export interface ExitDemoSessionDependencies {
  purgeDemoData: () => Promise<unknown>
  clientAuth: Pick<IClientAuthAdapter, 'deleteCurrentAnonymousUser'>
  completeDemoLogout: () => Promise<void>
}

/**
 * Coordinates immediate teardown of an interactive demo session:
 * 1. Deletes every Firestore document owned by the current anonymous user.
 * 2. Deletes the anonymous Firebase Auth account via `deleteUser(auth.currentUser)`
 *    (falling back safely to `signOut` on `auth/requires-recent-login`).
 * 3. Completes server-side cleanup fallback, clears the session cookie, and redirects to `/login`.
 */
export async function exitDemoSessionUseCase({
  purgeDemoData,
  clientAuth,
  completeDemoLogout,
}: ExitDemoSessionDependencies): Promise<void> {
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
