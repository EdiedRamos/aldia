import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const batchDelete = vi.fn()
  const batchCommit = vi.fn()
  const listUsers = vi.fn()
  const deleteUserAdmin = vi.fn()
  const getUserAdmin = vi.fn()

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
            collection() {
              return {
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
    docsByCollection,
    userDocsById,
    db,
    deleteUserClient: vi.fn(),
    signOutClient: vi.fn(),
    clientAuthState: { currentUser: null as unknown },
  }
})

vi.mock('@/lib/firebase-admin', () => ({
  getAdminDb: () => mocks.db,
  getAdminAuth: () => ({
    listUsers: mocks.listUsers,
    deleteUser: mocks.deleteUserAdmin,
    getUser: mocks.getUserAdmin,
  }),
}))

vi.mock('firebase/auth', () => ({
  signInAnonymously: vi.fn(),
  deleteUser: mocks.deleteUserClient,
  signOut: mocks.signOutClient,
}))

vi.mock('@/lib/firebase', () => ({
  get auth() {
    return mocks.clientAuthState
  },
}))

import { FirebaseClientAuthAdapter } from '@/features/auth/infrastructure/firebase-client-auth.adapter'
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
  })

  it('cleanupExpiredDemoData discovers expired anonymous users via adminAuth.listUsers(), deletes all owned docs (including visitor-created) and Auth user', async () => {
    const now = new Date('2026-06-16T15:00:00.000Z')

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

    const repo = new FirestoreDemoCleanupRepository()
    const summary = await repo.cleanupExpiredDemoData({
      now,
      limit: 200,
      maxUsers: 100,
    })

    expect(mocks.listUsers).toHaveBeenCalledTimes(1)
    expect(mocks.deleteUserAdmin).toHaveBeenCalledTimes(1)
    expect(mocks.deleteUserAdmin).toHaveBeenCalledWith('expired-anon-user')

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
      errors: 0,
    })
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
