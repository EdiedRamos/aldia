import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  updateTag: vi.fn(),
  revalidatePath: vi.fn(),
  getCurrentUser: vi.fn(),
  findContactsByUserId: vi.fn(),
  findLoansByUserId: vi.fn(),
  getWhatsAppTemplates: vi.fn(),
  findServicesByUserId: vi.fn(),
  findServicePaymentsByUserId: vi.fn(),
  createContact: vi.fn(),
  archiveLoan: vi.fn(),
  updateWhatsAppTemplates: vi.fn(),
  createService: vi.fn(),
  voidServicePayment: vi.fn(),
  purgeDemoUserWorkspace: vi.fn(),
}))

vi.mock('next/cache', () => ({
  cacheLife: mocks.cacheLife,
  cacheTag: mocks.cacheTag,
  updateTag: mocks.updateTag,
  revalidatePath: mocks.revalidatePath,
}))

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({
  getCurrentUser: mocks.getCurrentUser,
}))

vi.mock(
  '@/features/contacts/infrastructure/firestore-contact.repository',
  () => ({
    firestoreContactRepository: {
      findByUserId: mocks.findContactsByUserId,
    },
  })
)

vi.mock('@/features/loans/infrastructure/firestore-loan.repository', () => ({
  firestoreLoanRepository: {
    findByUserId: mocks.findLoansByUserId,
  },
}))

vi.mock(
  '@/features/loans/infrastructure/firestore-loan-settings.repository',
  () => ({
    firestoreLoanSettingsRepository: {
      getWhatsAppTemplates: mocks.getWhatsAppTemplates,
    },
  })
)

vi.mock(
  '@/features/services/infrastructure/firestore-service.repository',
  () => ({
    firestoreServiceRepository: {
      findByUserId: mocks.findServicesByUserId,
      findPaymentsByUserId: mocks.findServicePaymentsByUserId,
    },
  })
)

vi.mock('@/features/contacts/infrastructure/contacts.container', () => ({
  contactsContainer: {
    createContact: mocks.createContact,
  },
}))

vi.mock('@/features/loans/infrastructure/loans.container', () => ({
  loansContainer: {
    archiveLoan: mocks.archiveLoan,
    updateWhatsAppTemplates: mocks.updateWhatsAppTemplates,
  },
}))

vi.mock('@/features/services/infrastructure/services.container', () => ({
  servicesContainer: {
    createService: mocks.createService,
    voidServicePayment: mocks.voidServicePayment,
  },
}))

vi.mock('@/features/demo/infrastructure/demo.container', () => ({
  demoContainer: {
    purgeDemoUserWorkspace: mocks.purgeDemoUserWorkspace,
  },
}))

import {
  getCachedActiveContactsByUserId,
  getCachedContactsByUserId,
} from '@/features/contacts/infrastructure/cached-contact.queries'
import { createContactAction } from '@/features/contacts/presentation/actions/contact.actions'
import { purgeCurrentDemoDataAction } from '@/features/demo/presentation/actions/demo.actions'
import {
  getCachedLoansByUserId,
  getCachedWhatsAppTemplates,
} from '@/features/loans/infrastructure/cached-loan.queries'
import {
  archiveLoanAction,
  updateWhatsAppTemplatesAction,
} from '@/features/loans/presentation/actions/loan.actions'
import {
  getCachedServicePaymentsByUserId,
  getCachedServicesByUserId,
} from '@/features/services/infrastructure/cached-service.queries'
import {
  createServiceAction,
  voidServicePaymentAction,
} from '@/features/services/presentation/actions/service.actions'
import {
  contactsTag,
  loansTag,
  servicePaymentsTag,
  servicesTag,
  userTag,
  whatsappTemplatesTag,
} from '@/shared/cache/cache-tags'

describe('shared/cache/cache-tags', () => {
  it('builds deterministic user-scoped tags and rejects empty uids', () => {
    expect(userTag('uid-123')).toBe('user:uid-123')
    expect(contactsTag('uid-123')).toBe('user:uid-123:contacts')
    expect(loansTag('uid-123')).toBe('user:uid-123:loans')
    expect(servicesTag('uid-123')).toBe('user:uid-123:services')
    expect(servicePaymentsTag('uid-123')).toBe('user:uid-123:service-payments')
    expect(whatsappTemplatesTag('uid-123')).toBe(
      'user:uid-123:whatsapp-templates'
    )

    expect(contactsTag('  uid-123  ')).toBe('user:uid-123:contacts')
    expect(contactsTag('uid-a')).not.toBe(contactsTag('uid-b'))

    expect(() => userTag('')).toThrow(/non-empty user ID/i)
    expect(() => loansTag('   ')).toThrow(/non-empty user ID/i)
  })
})

describe('cached read queries', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('tags cached contacts, loans, whatsapp templates, services, and service payments with minutes profile', async () => {
    mocks.findContactsByUserId.mockResolvedValue([
      { id: 'c1', status: 'ACTIVE' },
      { id: 'c2', status: 'ARCHIVED' },
    ])
    mocks.findLoansByUserId.mockResolvedValue([{ id: 'l1' }])
    mocks.getWhatsAppTemplates.mockResolvedValue({
      directLoanTemplate: 'Hola',
      thirdPartyLoanTemplate: 'Hola tercero',
    })
    mocks.findServicesByUserId.mockResolvedValue([{ id: 's1' }])
    mocks.findServicePaymentsByUserId.mockResolvedValue([{ id: 'sp1' }])

    const allContacts = await getCachedContactsByUserId('u-1')
    expect(allContacts).toHaveLength(2)
    expect(mocks.cacheLife).toHaveBeenCalledWith('minutes')
    expect(mocks.cacheTag).toHaveBeenCalledWith('user:u-1', 'user:u-1:contacts')

    const activeContacts = await getCachedActiveContactsByUserId('u-1')
    expect(activeContacts.map((c) => c.id)).toEqual(['c1'])

    await getCachedLoansByUserId('u-1')
    expect(mocks.cacheTag).toHaveBeenCalledWith('user:u-1', 'user:u-1:loans')

    await getCachedWhatsAppTemplates('u-1')
    expect(mocks.cacheTag).toHaveBeenCalledWith(
      'user:u-1',
      'user:u-1:whatsapp-templates'
    )

    await getCachedServicesByUserId('u-1')
    expect(mocks.cacheTag).toHaveBeenCalledWith('user:u-1', 'user:u-1:services')

    await getCachedServicePaymentsByUserId('u-1')
    expect(mocks.cacheTag).toHaveBeenCalledWith(
      'user:u-1',
      'user:u-1:service-payments'
    )
  })
})

describe('Server Action cache tag invalidation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getCurrentUser.mockResolvedValue({
      uid: 'u-42',
      email: 'owner@example.com',
      name: 'Owner',
      avatar: '',
    })
  })

  it('invalidates contactsTag and all dependent routes on contact mutation', async () => {
    mocks.createContact.mockResolvedValue({ id: 'c1' })
    const formData = new FormData()
    formData.set('name', 'Ana')
    formData.set('phone', '3001234567')

    const result = await createContactAction(formData)

    expect(result).toEqual({ ok: true })
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:contacts')
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/contactos')
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/prestamos')
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('invalidates loansTag and whatsappTemplatesTag independently', async () => {
    mocks.archiveLoan.mockResolvedValue({ id: 'l1' })
    mocks.updateWhatsAppTemplates.mockResolvedValue({
      directLoanTemplate: 'Directo',
      thirdPartyLoanTemplate: 'Tercero',
    })

    await archiveLoanAction('l1')
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:loans')

    mocks.updateTag.mockClear()
    await updateWhatsAppTemplatesAction({
      directLoanTemplate: 'Directo',
      thirdPartyLoanTemplate: 'Tercero',
    })
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:whatsapp-templates')
  })

  it('invalidates servicesTag and servicePaymentsTag granullarly', async () => {
    mocks.createService.mockResolvedValue({ id: 's1' })
    await createServiceAction({
      name: 'Internet',
      billingDay: 15,
      startPeriod: '2026-12',
    })
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:services')
    expect(mocks.updateTag).not.toHaveBeenCalledWith(
      'user:u-42:service-payments'
    )

    mocks.updateTag.mockClear()
    mocks.voidServicePayment.mockResolvedValue({})
    await voidServicePaymentAction({
      serviceId: 's1',
      paymentId: 's1_2026-12',
      reason: 'Comprobante equivocado',
    })
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:services')
    expect(mocks.updateTag).toHaveBeenCalledWith('user:u-42:service-payments')
  })

  it('invalidates userTag on demo workspace purge', async () => {
    mocks.getCurrentUser.mockResolvedValue({
      uid: 'demo-uid',
      email: 'demo@aldia.app',
      name: 'Demo',
      avatar: '',
      isDemo: true,
    })
    mocks.purgeDemoUserWorkspace.mockResolvedValue({
      deletedDocuments: 10,
      storageFilesCleaned: 0,
    })

    const result = await purgeCurrentDemoDataAction()

    expect(result).toEqual({
      ok: true,
      deletedDocuments: 10,
      storageFilesCleaned: 0,
    })
    expect(mocks.updateTag).toHaveBeenCalledWith('user:demo-uid')
  })
})
