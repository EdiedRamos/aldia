import 'server-only'

import {
  cleanupExpiredDemoUseCase,
  type CleanupExpiredDemoInput,
} from '@/features/demo/application/cleanup-expired-demo.use-case'
import { seedDemoWorkspaceUseCase } from '@/features/demo/application/SeedDemoWorkspaceUseCase'
import type {
  DemoCleanupSummary,
  SeedDemoWorkspaceResult,
} from '@/features/demo/domain/demo-seed.types'
import { firestoreDemoCleanupRepository } from '@/features/demo/infrastructure/firestore-demo-cleanup.repository'
import { firestoreDemoWorkspaceRepository } from '@/features/demo/infrastructure/firestore-demo-workspace.repository'

/**
 * Composition root for the `demo` feature.
 */
export const demoContainer = {
  seedDemoWorkspace(userId: string): Promise<SeedDemoWorkspaceResult> {
    return seedDemoWorkspaceUseCase(
      { userId },
      { demoWorkspaceRepository: firestoreDemoWorkspaceRepository }
    )
  },

  cleanupExpiredDemoData(
    input?: CleanupExpiredDemoInput
  ): Promise<DemoCleanupSummary> {
    return cleanupExpiredDemoUseCase(input, {
      demoCleanupRepository: firestoreDemoCleanupRepository,
    })
  },
}
