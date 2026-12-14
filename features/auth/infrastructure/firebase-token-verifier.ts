import 'server-only'

import type { VerifiedIdentity } from '@/features/auth/domain/auth.entity'
import type { ITokenVerifier } from '@/features/auth/domain/auth.repository'
import { getAdminAuth } from '@/lib/firebase-admin'

export class FirebaseTokenVerifier implements ITokenVerifier {
  async verifyIdToken(idToken: string): Promise<VerifiedIdentity> {
    const decoded = await getAdminAuth().verifyIdToken(idToken, true)
    const isAnonymous = decoded.firebase?.sign_in_provider === 'anonymous'

    return {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      picture: decoded.picture,
      ...(isAnonymous ? { isAnonymous: true } : {}),
    }
  }
}

export const firebaseTokenVerifier = new FirebaseTokenVerifier()
