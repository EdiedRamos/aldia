import { deleteUser, signInAnonymously, signOut } from 'firebase/auth'

import type {
  AnonymousAuthCredential,
  DeleteAnonymousUserResult,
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

  async deleteCurrentAnonymousUser(): Promise<DeleteAnonymousUserResult> {
    const currentUser = auth.currentUser
    if (!currentUser) {
      return { deleted: false }
    }

    if (!currentUser.isAnonymous) {
      await signOut(auth).catch(() => {})
      return { deleted: false }
    }

    try {
      await deleteUser(currentUser)
      return { deleted: true }
    } catch (error) {
      const code = (error as { code?: string })?.code
      await signOut(auth).catch(() => {})

      if (code === 'auth/requires-recent-login') {
        return { deleted: false, requiresRecentLogin: true }
      }

      return { deleted: false }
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
