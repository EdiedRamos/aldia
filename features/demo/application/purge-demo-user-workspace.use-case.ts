import type {
  IDemoCleanupRepository,
  PurgeDemoUserResult,
} from '@/features/demo/domain/demo-seed.types'

export interface PurgeDemoUserWorkspaceInput {
  userId: string
  deleteAuthAccount?: boolean
}

export interface PurgeDemoUserWorkspaceDependencies {
  demoCleanupRepository: IDemoCleanupRepository
}

export interface PurgeDemoUserWorkspaceOutput extends PurgeDemoUserResult {
  authUserDeleted: boolean
}

/**
 * Deletes every Firestore document and Firebase Storage file owned by a demo user
 * across all collections and prefixes (both seeded and visitor-created records),
 * and optionally removes the anonymous Firebase Auth account.
 */
export async function purgeDemoUserWorkspaceUseCase(
  input: PurgeDemoUserWorkspaceInput,
  { demoCleanupRepository }: PurgeDemoUserWorkspaceDependencies
): Promise<PurgeDemoUserWorkspaceOutput> {
  const trimmedUserId = input.userId.trim()
  if (!trimmedUserId) {
    return {
      deletedDocuments: 0,
      storageFilesCleaned: 0,
      authUserDeleted: false,
    }
  }

  const { deletedDocuments, storageFilesCleaned } =
    await demoCleanupRepository.purgeDemoUserWorkspace(trimmedUserId)

  let authUserDeleted = false
  if (input.deleteAuthAccount) {
    const result =
      await demoCleanupRepository.deleteAnonymousAuthUser(trimmedUserId)
    authUserDeleted = result.deleted
  }

  return {
    deletedDocuments,
    storageFilesCleaned,
    authUserDeleted,
  }
}

export class PurgeDemoUserWorkspaceUseCase {
  constructor(private readonly deps: PurgeDemoUserWorkspaceDependencies) {}

  execute(
    input: PurgeDemoUserWorkspaceInput
  ): Promise<PurgeDemoUserWorkspaceOutput> {
    return purgeDemoUserWorkspaceUseCase(input, this.deps)
  }
}
