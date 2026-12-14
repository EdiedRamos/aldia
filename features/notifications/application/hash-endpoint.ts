import { createHash } from 'node:crypto'

/**
 * Computes a deterministic, Firestore-safe document ID from a Web Push endpoint URL.
 */
export function hashPushEndpoint(endpoint: string): string {
  return createHash('sha256').update(endpoint.trim()).digest('hex')
}
