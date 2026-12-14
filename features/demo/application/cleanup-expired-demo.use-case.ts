import {
  DEMO_CLEANUP_BATCH_LIMIT,
  DEMO_CLEANUP_MAX_USERS,
  type DemoCleanupSummary,
  type IDemoCleanupRepository,
} from '@/features/demo/domain/demo-seed.types'

export interface CleanupExpiredDemoInput {
  now?: Date
  limit?: number
  maxUsers?: number
}

export interface CleanupExpiredDemoDependencies {
  demoCleanupRepository: IDemoCleanupRepository
}

/**
 * Removes expired anonymous demo users (identified via Firebase Admin Auth
 * `listUsers()` where `providerData.length === 0` and creation time > 24h),
 * deletes all of their Firestore documents across every business collection
 * (including visitor-created records without `expiresAt`), and sweeps any
 * orphaned expired demo docs while enforcing strict per-run batch caps.
 */
export async function cleanupExpiredDemoUseCase(
  input: CleanupExpiredDemoInput = {},
  { demoCleanupRepository }: CleanupExpiredDemoDependencies
): Promise<DemoCleanupSummary> {
  const requestedLimit = input.limit ?? DEMO_CLEANUP_BATCH_LIMIT
  const safeLimit = Math.min(
    DEMO_CLEANUP_BATCH_LIMIT,
    Math.max(1, Math.floor(requestedLimit))
  )

  const requestedMaxUsers = input.maxUsers ?? DEMO_CLEANUP_MAX_USERS
  const safeMaxUsers = Math.min(
    DEMO_CLEANUP_BATCH_LIMIT,
    Math.max(1, Math.floor(requestedMaxUsers))
  )

  return demoCleanupRepository.cleanupExpiredDemoData({
    now: input.now ?? new Date(),
    limit: safeLimit,
    maxUsers: safeMaxUsers,
  })
}

export class CleanupExpiredDemoUseCase {
  constructor(private readonly deps: CleanupExpiredDemoDependencies) {}

  execute(input?: CleanupExpiredDemoInput): Promise<DemoCleanupSummary> {
    return cleanupExpiredDemoUseCase(input, this.deps)
  }
}
