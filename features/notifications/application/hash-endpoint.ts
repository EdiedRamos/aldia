import { createHash } from 'node:crypto'

/**
 * Computes a deterministic, Firestore-safe document ID from a Web Push endpoint URL.
 * When `userId` is provided, scopes the ID to that user to prevent cross-user
 * document collisions or overwrites (IDOR).
 */
export function hashPushEndpoint(endpoint: string, userId?: string): string {
  const normalizedEndpoint = endpoint.trim()
  const normalizedUserId = userId?.trim()
  const seed = normalizedUserId
    ? `${normalizedUserId}:${normalizedEndpoint}`
    : normalizedEndpoint

  return createHash('sha256').update(seed).digest('hex')
}
