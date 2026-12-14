import { signInAnonymously, signOut } from 'firebase/auth'

import type {
  AnonymousAuthCredential,
  IClientAuthAdapter,
  ISessionExchangeClient,
} from '@/features/auth/domain/auth.repository'
import { auth } from '@/lib/firebase'

export class FirebaseClientAuthAdapter implements IClientAuthAdapter {
  async signInAnonymously(): Promise<AnonymousAuthCredential> {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {})
    }

    const result = await signInAnonymously(auth)
    const idToken = await result.user.getIdToken()

    return {
      uid: result.user.uid,
      idToken,
    }
  }

  async signOut(): Promise<void> {
    await signOut(auth)
  }
}

export class SessionApiExchangeClient implements ISessionExchangeClient {
  async createSessionFromIdToken(idToken: string): Promise<void> {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    })

    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as {
        error?: string
      } | null
      console.error('[/api/auth/session]', response.status, data)
      throw new Error(
        response.status === 500
          ? 'El servidor no está configurado correctamente.'
          : (data?.error ??
              'No se pudo iniciar el modo demo. Inténtalo de nuevo.')
      )
    }
  }
}

export const firebaseClientAuthAdapter = new FirebaseClientAuthAdapter()
export const sessionApiExchangeClient = new SessionApiExchangeClient()
