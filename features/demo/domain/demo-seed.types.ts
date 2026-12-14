import type { ContactStatus } from '@/features/contacts/domain/contact.entity'
import type {
  LoanDirection,
  LoanInstallment,
  LoanInterestModel,
  LoanPayment,
  LoanStatus,
} from '@/features/loans/domain/loan.entity'
import type {
  ReceiptType,
  ServicePaymentStatus,
  ServiceStatus,
} from '@/features/services/domain/service.entity'

export const DEMO_TTL_HOURS = 24
export const DEMO_TTL_MS = DEMO_TTL_HOURS * 60 * 60 * 1000
export const DEMO_CLEANUP_BATCH_LIMIT = 200

export interface DemoMetadata {
  isDemo: true
  expiresAt: Date
}

export interface DemoSeedContactRecord extends DemoMetadata {
  id: string
  userId: string
  name: string
  phone: string
  guarantorContactId: null
  photoPath: null
  notes: string
  status: ContactStatus
}

export interface DemoSeedLoanRecord extends DemoMetadata {
  id: string
  userId: string
  contactId: string
  direction: LoanDirection
  principalAmount: number
  interestRate: number
  interestModel: LoanInterestModel
  totalPrincipalDue: number
  totalInterestDue: number
  paidPrincipal: number
  paidInterest: number
  installments: LoanInstallment[]
  payments: LoanPayment[]
  disbursementDate: string
  disbursementReceiptPath: null
  monthlyBillingDay: number | null
  nextInterestDueDate: string | null
  status: LoanStatus
  parentLoanId: null
  notes: string
}

export interface DemoSeedServiceRecord extends DemoMetadata {
  id: string
  userId: string
  name: string
  billingDay: number
  startPeriod: string
  paymentUrl: string | null
  referenceCode: string | null
  status: ServiceStatus
}

export interface DemoSeedServicePaymentRecord extends DemoMetadata {
  id: string
  userId: string
  serviceId: string
  period: string
  paidAt: Date
  receiptUrl: string
  receiptType: ReceiptType
  receiptPath: string
  status: ServicePaymentStatus
  voidedAt: null
  voidReason: null
}

export interface DemoWorkspaceSeedBundle {
  userId: string
  expiresAt: Date
  contacts: DemoSeedContactRecord[]
  loans: DemoSeedLoanRecord[]
  services: DemoSeedServiceRecord[]
  servicePayments: DemoSeedServicePaymentRecord[]
}

export interface SeedDemoWorkspaceResult {
  seeded: boolean
  contactsCreated: number
  loansCreated: number
  servicesCreated: number
  servicePaymentsCreated: number
}

export interface DemoCleanupSummary {
  deletedDocuments: number
  deletedUsers: number
  errors: number
}

export interface IDemoWorkspaceRepository {
  hasWorkspaceRecords(userId: string): Promise<boolean>
  seedWorkspaceBatch(bundle: DemoWorkspaceSeedBundle): Promise<void>
}

export interface IDemoCleanupRepository {
  cleanupExpiredDemoData(params: {
    now: Date
    limit: number
  }): Promise<DemoCleanupSummary>
}
