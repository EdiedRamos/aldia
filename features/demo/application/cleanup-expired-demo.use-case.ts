import {
  DEMO_CLEANUP_BATCH_LIMIT,
  type DemoCleanupSummary,
  type IDemoCleanupRepository,
} from '@/features/demo/domain/demo-seed.types'

export interface CleanupExpiredDemoInput {
  now?: Date
  limit?: number
}

export interface CleanupExpiredDemoDependencies {
  demoCleanupRepository: IDemoCleanupRepository
}

/**
 * Removes expired demo documents and anonymous demo users whose `expiresAt`
 * timestamp has passed, enforcing a hard per-run batch limit (default 200)
 * to keep Firestore read/write usage minimal.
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

  return demoCleanupRepository.cleanupExpiredDemoData({
    now: input.now ?? new Date(),
    limit: safeLimit,
  })
}

export class CleanupExpiredDemoUseCase {
  constructor(private readonly deps: CleanupExpiredDemoDependencies) {}

  execute(input?: CleanupExpiredDemoInput): Promise<DemoCleanupSummary> {
    return cleanupExpiredDemoUseCase(input, this.deps)
  }
}
