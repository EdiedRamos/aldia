import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const batchDelete = vi.fn()
  const batchCommit = vi.fn()
  const listUsers = vi.fn()
  const deleteUserAdmin = vi.fn()
  const getUserAdmin = vi.fn()
  const getFilesAdmin = vi.fn()
  const deleteFilesAdmin = vi.fn()
  const deleteFileAdmin = vi.fn()
  const querySelect = vi.fn()
  const storageBucketAdmin = vi.fn()
  const storageRefClient = vi.fn()
  const listAllClient = vi.fn()
  const deleteObjectClient = vi.fn()

  const docsByCollection: Record<string, Array<{ ref: { path: string } }>> = {}
  const userDocsById: Record<
    string,
    {
      exists: boolean
      settings: Array<{ ref: { path: string } }>
    }
  > = {}

  const makeQuery = (collectionName: string, userIdFilter?: string) => ({
    where(field: string, _op: string, value: unknown) {
      if (field === 'userId' && typeof value === 'string') {
        return makeQuery(collectionName, value)
      }
      return makeQuery(collectionName, userIdFilter)
    },
    limit() {
      return makeQuery(collectionName, userIdFilter)
    },
    select(...fields: string[]) {
      querySelect(collectionName, fields)
      return makeQuery(collectionName, userIdFilter)
    },
    async get() {
      const key = userIdFilter
        ? `${collectionName}::${userIdFilter}`
        : `${collectionName}::orphan`
      return { docs: docsByCollection[key] ?? [] }
    },
  })

  const db = {
    collection(name: string) {
      return {
        ...makeQuery(name),
        doc(id: string) {
          return {
            path: `${name}/${id}`,
            async get() {
              const record = userDocsById[id]
              return { exists: Boolean(record?.exists) }
            },
            collection(subName: string) {
              return {
                select(...fields: string[]) {
                  querySelect(`${name}/${id}/${subName}`, fields)
                  return {
                    async get() {
                      return { docs: userDocsById[id]?.settings ?? [] }
                    },
                  }
                },
                async get() {
                  return { docs: userDocsById[id]?.settings ?? [] }
                },
              }
            },
          }
        },
      }
    },
    batch: () => ({
      delete: batchDelete,
      commit: batchCommit,
    }),
  }

  return {
    batchDelete,
    batchCommit,
    listUsers,
    deleteUserAdmin,
    getUserAdmin,
    getFilesAdmin,
    deleteFilesAdmin,
    deleteFileAdmin,
    querySelect,
    storageBucketAdmin,
    storageRefClient,
    listAllClient,
    deleteObjectClient,
    docsByCollection,
    userDocsById,
    db,
    deleteUserClient: vi.fn(),
    signOutClient: vi.fn(),
    clientAuthState: { currentUser: null as unknown },
    clientStorageState: { app: 'mock-storage' },
  }
})

vi.mock('@/lib/firebase-admin', () => ({
  getAdminDb: () => mocks.db,
  getAdminAuth: () => ({
    listUsers: mocks.listUsers,
    deleteUser: mocks.deleteUserAdmin,
    getUser: mocks.getUserAdmin,
  }),
  getAdminStorage: () => ({
    bucket: mocks.storageBucketAdmin,
  }),
}))

vi.mock('firebase/auth', () => ({
  signInAnonymously: vi.fn(),
  deleteUser: mocks.deleteUserClient,
  signOut: mocks.signOutClient,
}))

vi.mock('firebase/storage', () => ({
  ref: mocks.storageRefClient,
  listAll: mocks.listAllClient,
  deleteObject: mocks.deleteObjectClient,
}))

vi.mock('@/lib/firebase', () => ({
  get auth() {
    return mocks.clientAuthState
  },
  get storage() {
    return mocks.clientStorageState
  },
}))

import { FirebaseClientAuthAdapter } from '@/features/auth/infrastructure/firebase-client-auth.adapter'
import { FirebaseClientDemoStorageCleanup } from '@/features/demo/infrastructure/firebase-client-demo-storage.cleanup'
import { FirestoreDemoCleanupRepository } from '@/features/demo/infrastructure/firestore-demo-cleanup.repository'

describe('FirestoreDemoCleanupRepository & FirebaseClientAuthAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const key of Object.keys(mocks.docsByCollection)) {
      delete mocks.docsByCollection[key]
    }
    for (const key of Object.keys(mocks.userDocsById)) {
      delete mocks.userDocsById[key]
    }
    mocks.batchCommit.mockResolvedValue(undefined)
    mocks.deleteUserAdmin.mockResolvedValue(undefined)
    mocks.signOutClient.mockResolvedValue(undefined)
    mocks.clientAuthState.currentUser = null
    mocks.getFilesAdmin.mockResolvedValue([[]])
    mocks.deleteFilesAdmin.mockResolvedValue(undefined)
    mocks.deleteFileAdmin.mockResolvedValue(undefined)
    mocks.storageBucketAdmin.mockReturnValue({
      getFiles: mocks.getFilesAdmin,
      deleteFiles: mocks.deleteFilesAdmin,
    })
    mocks.storageRefClient.mockImplementation(
      (_storage: unknown, path: string) => ({ fullPath: path })
    )
    mocks.listAllClient.mockResolvedValue({ items: [], prefixes: [] })
    mocks.deleteObjectClient.mockResolvedValue(undefined)
  })

  it('cleanupExpiredDemoData discovers expired anonymous users via adminAuth.listUsers(), deletes all owned docs, storage files, and Auth user in order', async () => {
    const now = new Date('2026-06-16T15:00:00.000Z')
    const callOrder: string[] = []

    mocks.listUsers.mockResolvedValue({
      users: [
        {
          uid: 'real-google-user',
          email: 'owner@example.com',
          providerData: [{ providerId: 'google.com' }],
          metadata: { creationTime: 'Mon, 01 Jun 2026 10:00:00 GMT' },
        },
        {
          uid: 'fresh-anon-user',
          providerData: [],
          metadata: { creationTime: 'Tue, 16 Jun 2026 10:00:00 GMT' },
        },
        {
          uid: 'expired-anon-user',
          providerData: [],
          metadata: { creationTime: 'Mon, 15 Jun 2026 10:00:00 GMT' },
        },
      ],
      pageToken: undefined,
    })

    // Visitor-created docs (no expiresAt needed) + seeded docs across collections
    mocks.docsByCollection['loans::expired-anon-user'] = [
      { ref: { path: 'loans/loan-seed-1' } },
      { ref: { path: 'loans/loan-visitor-created' } },
    ]
    mocks.docsByCollection['contacts::expired-anon-user'] = [
      { ref: { path: 'contacts/c1' } },
    ]
    mocks.docsByCollection['services::expired-anon-user'] = [
      { ref: { path: 'services/s1' } },
    ]
    mocks.docsByCollection['servicePayments::expired-anon-user'] = [
      { ref: { path: 'servicePayments/sp1' } },
    ]
    mocks.docsByCollection['push_subscriptions::expired-anon-user'] = [
      { ref: { path: 'push_subscriptions/ps1' } },
    ]
    mocks.userDocsById['expired-anon-user'] = {
      exists: true,
      settings: [
        { ref: { path: 'users/expired-anon-user/settings/whatsappTemplates' } },
      ],
    }

    const makeAdminFile = (name: string) => ({
      name,
      delete: vi.fn(async (options?: { ignoreNotFound?: boolean }) => {
        mocks.deleteFileAdmin(name, options)
        callOrder.push(`storage:${name}`)
      }),
    })

    mocks.getFilesAdmin.mockImplementation(
      async ({ prefix }: { prefix: string }) => {
        if (prefix === 'receipts/expired-anon-user/') {
          return [[makeAdminFile('receipts/expired-anon-user/s1/2026-06.webp')]]
        }
        if (prefix === 'loans/expired-anon-user/') {
          return [
            [
              makeAdminFile('loans/expired-anon-user/l1/disbursement.webp'),
              makeAdminFile('loans/expired-anon-user/l1/payment_1.pdf'),
            ],
          ]
        }
        return [[]]
      }
    )
    mocks.deleteUserAdmin.mockImplementation(async (uid: string) => {
      callOrder.push(`auth:${uid}`)
    })

    const repo = new FirestoreDemoCleanupRepository()
    const summary = await repo.cleanupExpiredDemoData({
      now,
      limit: 200,
      maxUsers: 100,
    })

    expect(mocks.listUsers).toHaveBeenCalledTimes(1)
    expect(mocks.deleteUserAdmin).toHaveBeenCalledTimes(1)
    expect(mocks.deleteUserAdmin).toHaveBeenCalledWith('expired-anon-user')
    expect(mocks.deleteFilesAdmin).not.toHaveBeenCalled()
    expect(mocks.deleteFileAdmin).toHaveBeenCalledTimes(3)
    expect(mocks.deleteFileAdmin).toHaveBeenCalledWith(
      'receipts/expired-anon-user/s1/2026-06.webp',
      { ignoreNotFound: true }
    )
    expect(mocks.deleteFileAdmin).toHaveBeenCalledWith(
      'loans/expired-anon-user/l1/disbursement.webp',
      { ignoreNotFound: true }
    )
    expect(mocks.deleteFileAdmin).toHaveBeenCalledWith(
      'loans/expired-anon-user/l1/payment_1.pdf',
      { ignoreNotFound: true }
    )
    expect(mocks.querySelect).toHaveBeenCalledWith('loans', [])
    expect(mocks.querySelect).toHaveBeenCalledWith(
      'users/expired-anon-user/settings',
      []
    )
    expect(callOrder).toEqual([
      'storage:receipts/expired-anon-user/s1/2026-06.webp',
      'storage:loans/expired-anon-user/l1/disbursement.webp',
      'storage:loans/expired-anon-user/l1/payment_1.pdf',
      'auth:expired-anon-user',
    ])

    const deletedPaths = mocks.batchDelete.mock.calls.map(
      (call) => (call[0] as { path: string }).path
    )
    expect(deletedPaths).toEqual(
      expect.arrayContaining([
        'loans/loan-seed-1',
        'loans/loan-visitor-created',
        'contacts/c1',
        'services/s1',
        'servicePayments/sp1',
        'push_subscriptions/ps1',
        'users/expired-anon-user/settings/whatsappTemplates',
        'users/expired-anon-user',
      ])
    )
    expect(summary).toEqual({
      demoUsersCleaned: 1,
      deletedUsers: 1,
      deletedDocuments: 8,
      storageFilesCleaned: 3,
      errors: 0,
    })
  })

  it('cleanupExpiredDemoData continues cleaning Firestore and Auth user even if Storage cleanup fails for a prefix', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const now = new Date('2026-06-16T15:00:00.000Z')

    mocks.listUsers.mockResolvedValue({
      users: [
        {
          uid: 'expired-no-files',
          providerData: [],
          metadata: { creationTime: 'Mon, 15 Jun 2026 10:00:00 GMT' },
        },
      ],
      pageToken: undefined,
    })
    mocks.docsByCollection['loans::expired-no-files'] = [
      { ref: { path: 'loans/l-1' } },
    ]
    mocks.getFilesAdmin.mockRejectedValueOnce(new Error('storage error'))
    mocks.getFilesAdmin.mockResolvedValue([[]])

    const repo = new FirestoreDemoCleanupRepository()
    const summary = await repo.cleanupExpiredDemoData({
      now,
      limit: 200,
      maxUsers: 100,
    })

    expect(mocks.deleteUserAdmin).toHaveBeenCalledWith('expired-no-files')
    expect(summary).toEqual({
      demoUsersCleaned: 1,
      deletedUsers: 1,
      deletedDocuments: 1,
      storageFilesCleaned: 0,
      errors: 0,
    })
    consoleSpy.mockRestore()
  })

  it('FirebaseClientDemoStorageCleanup recursively lists and deletes files for anonymous users and skips real users', async () => {
    const cleanup = new FirebaseClientDemoStorageCleanup()

    // Non-anonymous user must never have storage files touched
    mocks.clientAuthState.currentUser = { uid: 'real-user', isAnonymous: false }
    const realResult = await cleanup.deleteCurrentUserStorageFiles()
    expect(realResult).toEqual({ deletedFiles: 0 })
    expect(mocks.listAllClient).not.toHaveBeenCalled()

    // Anonymous user with nested service/loan/contact folders
    mocks.clientAuthState.currentUser = {
      uid: 'anon-demo-9',
      isAnonymous: true,
    }
    const loanSubfolder = { fullPath: 'loans/anon-demo-9/loan-1' }
    const receiptSubfolder = { fullPath: 'receipts/anon-demo-9/svc-1' }
    const file1 = { fullPath: 'loans/anon-demo-9/loan-1/disbursement.webp' }
    const file2 = { fullPath: 'loans/anon-demo-9/loan-1/payment_1.pdf' }
    const file3 = { fullPath: 'receipts/anon-demo-9/svc-1/2026-06.webp' }

    mocks.listAllClient.mockImplementation(
      async (folderRef: { fullPath: string }) => {
        if (folderRef.fullPath === 'receipts/anon-demo-9') {
          return { items: [], prefixes: [receiptSubfolder] }
        }
        if (folderRef.fullPath === 'receipts/anon-demo-9/svc-1') {
          return { items: [file3], prefixes: [] }
        }
        if (folderRef.fullPath === 'loans/anon-demo-9') {
          return { items: [], prefixes: [loanSubfolder] }
        }
        if (folderRef.fullPath === 'loans/anon-demo-9/loan-1') {
          return { items: [file1, file2], prefixes: [] }
        }
        return { items: [], prefixes: [] }
      }
    )

    const anonResult = await cleanup.deleteCurrentUserStorageFiles()
    expect(anonResult).toEqual({ deletedFiles: 3 })
    expect(mocks.deleteObjectClient).toHaveBeenCalledTimes(3)
    expect(mocks.deleteObjectClient).toHaveBeenCalledWith(file1)
    expect(mocks.deleteObjectClient).toHaveBeenCalledWith(file2)
    expect(mocks.deleteObjectClient).toHaveBeenCalledWith(file3)
  })

  it('deleteAnonymousAuthUser refuses to delete non-anonymous real users', async () => {
    mocks.getUserAdmin.mockResolvedValue({
      uid: 'real-user',
      providerData: [{ providerId: 'google.com' }],
    })

    const repo = new FirestoreDemoCleanupRepository()
    const result = await repo.deleteAnonymousAuthUser('real-user')

    expect(result).toEqual({ deleted: false })
    expect(mocks.deleteUserAdmin).not.toHaveBeenCalled()
  })

  it('FirebaseClientAuthAdapter.deleteCurrentAnonymousUser deletes anonymous user and falls back to signOut on auth/requires-recent-login', async () => {
    const adapter = new FirebaseClientAuthAdapter()

    // Happy path
    const anonUser = { uid: 'anon-1', isAnonymous: true }
    mocks.clientAuthState.currentUser = anonUser
    mocks.deleteUserClient.mockResolvedValueOnce(undefined)

    const okResult = await adapter.deleteCurrentAnonymousUser()
    expect(okResult).toEqual({ deleted: true })
    expect(mocks.deleteUserClient).toHaveBeenCalledWith(anonUser)
    expect(mocks.signOutClient).not.toHaveBeenCalled()

    // auth/requires-recent-login fallback
    mocks.deleteUserClient.mockRejectedValueOnce({
      code: 'auth/requires-recent-login',
    })

    const fallbackResult = await adapter.deleteCurrentAnonymousUser()
    expect(fallbackResult).toEqual({
      deleted: false,
      requiresRecentLogin: true,
    })
    expect(mocks.signOutClient).toHaveBeenCalledTimes(1)
  })
})
