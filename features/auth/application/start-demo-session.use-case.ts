import type {
  IClientAuthAdapter,
  ISessionExchangeClient,
} from '@/features/auth/domain/auth.repository'

export interface StartDemoSessionDependencies {
  clientAuth: IClientAuthAdapter
  sessionExchange: ISessionExchangeClient
}

export interface StartDemoSessionResult {
  uid: string
}

/**
 * Initiates an isolated anonymous Firebase Auth session and exchanges the
 * resulting ID token for an HTTP-only demo session cookie via `/api/auth/session`.
 * Rolls back the client Firebase session if the server rejects the exchange.
 */
export async function startDemoSessionUseCase({
  clientAuth,
  sessionExchange,
}: StartDemoSessionDependencies): Promise<StartDemoSessionResult> {
  const credential = await clientAuth.signInAnonymously()

  try {
    await sessionExchange.createSessionFromIdToken(credential.idToken)
  } catch (error) {
    await clientAuth.signOut().catch(() => {})
    throw error
  }

  return {
    uid: credential.uid,
  }
}

export class StartDemoSessionUseCase {
  constructor(private readonly deps: StartDemoSessionDependencies) {}

  execute(): Promise<StartDemoSessionResult> {
    return startDemoSessionUseCase(this.deps)
  }
}
