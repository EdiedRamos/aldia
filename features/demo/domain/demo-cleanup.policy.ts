import { DEMO_TTL_MS } from '@/features/demo/domain/demo-seed.types'

export interface AuthUserCleanupCandidate {
  uid: string
  email?: string | null
  providerData: ReadonlyArray<unknown>
  metadata?: {
    creationTime?: string | null
  }
}

/**
 * Pure domain predicate identifying an expired Firebase Auth anonymous account:
 * - Has no linked auth providers (`providerData.length === 0`) and no email.
 * - Has a valid `metadata.creationTime` strictly older than `ttlMs` (default 24h)
 *   relative to `now`.
 */
export function isExpiredAnonymousAuthUser(
  user: AuthUserCleanupCandidate,
  now: Date = new Date(),
  ttlMs: number = DEMO_TTL_MS
): boolean {
  if (user.providerData.length > 0) {
    return false
  }

  if (typeof user.email === 'string' && user.email.trim().length > 0) {
    return false
  }

  const rawCreationTime = user.metadata?.creationTime
  if (!rawCreationTime) {
    return false
  }

  const createdAtMs = Date.parse(rawCreationTime)
  if (Number.isNaN(createdAtMs)) {
    return false
  }

  return now.getTime() - createdAtMs >= ttlMs
}
