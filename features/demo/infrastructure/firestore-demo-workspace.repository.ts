import 'server-only'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'

import type {
  DemoWorkspaceSeedBundle,
  IDemoWorkspaceRepository,
} from '@/features/demo/domain/demo-seed.types'
import { getAdminDb } from '@/lib/firebase-admin'

const CONTACTS_COLLECTION = 'contacts'
const LOANS_COLLECTION = 'loans'
const SERVICES_COLLECTION = 'services'
const SERVICE_PAYMENTS_COLLECTION = 'servicePayments'

export class FirestoreDemoWorkspaceRepository implements IDemoWorkspaceRepository {
  async hasWorkspaceRecords(userId: string): Promise<boolean> {
    const db = getAdminDb()
    const [loansSnap, servicesSnap] = await Promise.all([
      db
        .collection(LOANS_COLLECTION)
        .where('userId', '==', userId)
        .limit(1)
        .get(),
      db
        .collection(SERVICES_COLLECTION)
        .where('userId', '==', userId)
        .limit(1)
        .get(),
    ])

    return !loansSnap.empty || !servicesSnap.empty
  }

  async seedWorkspaceBatch(bundle: DemoWorkspaceSeedBundle): Promise<void> {
    const db = getAdminDb()
    const batch = db.batch()
    const expiresAtTimestamp = Timestamp.fromDate(bundle.expiresAt)

    for (const contact of bundle.contacts) {
      const ref = db.collection(CONTACTS_COLLECTION).doc(contact.id)
      batch.set(ref, {
        userId: contact.userId,
        name: contact.name,
        phone: contact.phone,
        guarantorContactId: contact.guarantorContactId,
        photoPath: contact.photoPath,
        notes: contact.notes,
        status: contact.status,
        isDemo: true,
        expiresAt: expiresAtTimestamp,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      })
    }

    for (const loan of bundle.loans) {
      const ref = db.collection(LOANS_COLLECTION).doc(loan.id)
      batch.set(ref, {
        userId: loan.userId,
        contactId: loan.contactId,
        direction: loan.direction,
        principalAmount: loan.principalAmount,
        interestRate: loan.interestRate,
        interestModel: loan.interestModel,
        totalPrincipalDue: loan.totalPrincipalDue,
        totalInterestDue: loan.totalInterestDue,
        paidPrincipal: loan.paidPrincipal,
        paidInterest: loan.paidInterest,
        installments: loan.installments,
        payments: loan.payments,
        disbursementDate: loan.disbursementDate,
        disbursementReceiptPath: loan.disbursementReceiptPath,
        monthlyBillingDay: loan.monthlyBillingDay,
        nextInterestDueDate: loan.nextInterestDueDate,
        status: loan.status,
        parentLoanId: loan.parentLoanId,
        notes: loan.notes,
        isDemo: true,
        expiresAt: expiresAtTimestamp,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      })
    }

    for (const service of bundle.services) {
      const ref = db.collection(SERVICES_COLLECTION).doc(service.id)
      batch.set(ref, {
        userId: service.userId,
        name: service.name,
        billingDay: service.billingDay,
        startPeriod: service.startPeriod,
        paymentUrl: service.paymentUrl,
        referenceCode: service.referenceCode,
        status: service.status,
        isDemo: true,
        expiresAt: expiresAtTimestamp,
        createdAt: FieldValue.serverTimestamp(),
      })
    }

    for (const payment of bundle.servicePayments) {
      const ref = db.collection(SERVICE_PAYMENTS_COLLECTION).doc(payment.id)
      batch.set(ref, {
        userId: payment.userId,
        serviceId: payment.serviceId,
        period: payment.period,
        paidAt: Timestamp.fromDate(payment.paidAt),
        receiptUrl: payment.receiptUrl,
        receiptType: payment.receiptType,
        receiptPath: payment.receiptPath,
        status: payment.status,
        voidedAt: payment.voidedAt,
        voidReason: payment.voidReason,
        isDemo: true,
        expiresAt: expiresAtTimestamp,
      })
    }

    await batch.commit()
  }
}

export const firestoreDemoWorkspaceRepository =
  new FirestoreDemoWorkspaceRepository()
