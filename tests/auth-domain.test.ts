import { describe, expect, it } from 'vitest'

import {
  buildInitialUserProfile,
  DEFAULT_USER_PROFILE_POLICY,
  isEmailAllowed,
  normalizeEmail,
  normalizeGooglePhotoUrl,
} from '@/features/auth/domain/auth.entity'
import { createSessionPayloadSchema } from '@/features/auth/domain/auth.schemas'

describe('features/auth/domain/auth.entity', () => {
  it('normalizes email strings by trimming and lowercasing', () => {
    expect(normalizeEmail('  Admin@Example.COM ')).toBe('admin@example.com')
    expect(normalizeEmail('   ')).toBeNull()
    expect(normalizeEmail(null)).toBeNull()
    expect(normalizeEmail(undefined)).toBeNull()
  })

  it('evaluates allowlist rule strictly requiring active === true', () => {
    expect(isEmailAllowed(null)).toBe(false)
    expect(isEmailAllowed({ email: 'a@b.com', active: false })).toBe(false)
    expect(isEmailAllowed({ email: 'a@b.com', active: true })).toBe(true)
  })

  it('normalizes Google profile photo URLs and clears empty or invalid values', () => {
    expect(
      normalizeGooglePhotoUrl(
        'https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c'
      )
    ).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c')

    expect(
      normalizeGooglePhotoUrl(
        '  https://lh4.googleusercontent.com/a/ACg8ocK123=s64-c-mo  '
      )
    ).toBe('https://lh4.googleusercontent.com/a/ACg8ocK123=s256-c-mo')

    expect(
      normalizeGooglePhotoUrl(
        'https://lh3.googleusercontent.com/a/ACg8ocK123=s96'
      )
    ).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c')

    expect(
      normalizeGooglePhotoUrl(
        'https://lh3.googleusercontent.com/a/ACg8ocK123?sz=50'
      )
    ).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123?sz=256')

    expect(
      normalizeGooglePhotoUrl('https://lh3.googleusercontent.com/a/ACg8ocK123')
    ).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c')

    expect(
      normalizeGooglePhotoUrl(
        'https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c'
      )
    ).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c')

    expect(normalizeGooglePhotoUrl('https://example.com/avatar.png')).toBe(
      'https://example.com/avatar.png'
    )

    expect(normalizeGooglePhotoUrl('')).toBeNull()
    expect(normalizeGooglePhotoUrl('   ')).toBeNull()
    expect(normalizeGooglePhotoUrl(null)).toBeNull()
    expect(normalizeGooglePhotoUrl(undefined)).toBeNull()
    expect(normalizeGooglePhotoUrl('not-a-valid-url')).toBeNull()
    expect(normalizeGooglePhotoUrl('javascript:alert(1)')).toBeNull()
  })

  it('builds initial user profile using domain-level defaults', () => {
    const profile = buildInitialUserProfile(
      {
        uid: 'u1',
        email: 'admin@example.com',
        displayName: 'Admin',
        photoURL: 'https://example.com/avatar.png',
      },
      '2026-11-19T00:00:00.000Z'
    )

    expect(profile).toEqual({
      uid: 'u1',
      email: 'admin@example.com',
      displayName: 'Admin',
      photoURL: 'https://example.com/avatar.png',
      role: DEFAULT_USER_PROFILE_POLICY.role,
      createdAt: '2026-11-19T00:00:00.000Z',
      updatedAt: '2026-11-19T00:00:00.000Z',
      whatsappConfig: {
        status: 'DISCONNECTED',
        phone: null,
        connectedAt: null,
      },
      preferences: {
        currency: 'COP',
        reminderDaysBefore: 3,
      },
    })
  })
})

describe('features/auth/domain/auth.schemas', () => {
  it('validates createSessionPayloadSchema', () => {
    expect(createSessionPayloadSchema.parse({ idToken: ' tok-123 ' })).toEqual({
      idToken: 'tok-123',
    })
    expect(() => createSessionPayloadSchema.parse({ idToken: '   ' })).toThrow()
    expect(() => createSessionPayloadSchema.parse({})).toThrow()
  })
})
