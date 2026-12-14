import { buildDemoWorkspaceSeedBundle } from '@/features/demo/domain/demo-seed.builder'
import type {
  IDemoWorkspaceRepository,
  SeedDemoWorkspaceResult,
} from '@/features/demo/domain/demo-seed.types'

export interface SeedDemoWorkspaceInput {
  userId: string
  now?: Date
}

export interface SeedDemoWorkspaceDependencies {
  demoWorkspaceRepository: IDemoWorkspaceRepository
}

/**
 * Seeds a realistic COP demo workspace (3 contacts, 3 loans, 4 recurring services
 * and their payment history) when an anonymous demo user does not yet have records.
 */
export async function seedDemoWorkspaceUseCase(
  input: SeedDemoWorkspaceInput,
  { demoWorkspaceRepository }: SeedDemoWorkspaceDependencies
): Promise<SeedDemoWorkspaceResult> {
  const trimmedUserId = input.userId.trim()
  if (!trimmedUserId) {
    return {
      seeded: false,
      contactsCreated: 0,
      loansCreated: 0,
      servicesCreated: 0,
      servicePaymentsCreated: 0,
    }
  }

  const alreadyHasRecords =
    await demoWorkspaceRepository.hasWorkspaceRecords(trimmedUserId)

  if (alreadyHasRecords) {
    return {
      seeded: false,
      contactsCreated: 0,
      loansCreated: 0,
      servicesCreated: 0,
      servicePaymentsCreated: 0,
    }
  }

  const bundle = buildDemoWorkspaceSeedBundle(
    trimmedUserId,
    input.now ?? new Date()
  )
  await demoWorkspaceRepository.seedWorkspaceBatch(bundle)

  return {
    seeded: true,
    contactsCreated: bundle.contacts.length,
    loansCreated: bundle.loans.length,
    servicesCreated: bundle.services.length,
    servicePaymentsCreated: bundle.servicePayments.length,
  }
}

export class SeedDemoWorkspaceUseCase {
  constructor(private readonly deps: SeedDemoWorkspaceDependencies) {}

  execute(input: SeedDemoWorkspaceInput): Promise<SeedDemoWorkspaceResult> {
    return seedDemoWorkspaceUseCase(input, this.deps)
  }
}
