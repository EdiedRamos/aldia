import { afterEach, describe, expect, it } from 'vitest'

import nextConfig from '@/next.config'

const ORIGINAL_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID

describe('next.config Firebase Auth reverse proxy', () => {
  afterEach(() => {
    if (ORIGINAL_PROJECT_ID === undefined) {
      delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    } else {
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = ORIGINAL_PROJECT_ID
    }
  })

  it('rewrites /__/auth/:path* and /__/firebase/init.json to the Firebase project domain', async () => {
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'aldia-prod'

    const rewrites = await nextConfig.rewrites?.()

    expect(rewrites).toEqual([
      {
        source: '/__/auth/:path*',
        destination: 'https://aldia-prod.firebaseapp.com/__/auth/:path*',
      },
      {
        source: '/__/firebase/init.json',
        destination: 'https://aldia-prod.firebaseapp.com/__/firebase/init.json',
      },
    ])
  })

  it('returns an empty rewrite list when NEXT_PUBLIC_FIREBASE_PROJECT_ID is unset', async () => {
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID

    const rewrites = await nextConfig.rewrites?.()

    expect(rewrites).toEqual([])
  })

  it('keeps cacheComponents enabled and excludes Firebase Auth proxy paths from X-Frame-Options: DENY', async () => {
    expect(nextConfig.cacheComponents).toBe(true)

    const headers = await nextConfig.headers?.()
    const globalSecurityRule = headers?.find((rule) =>
      rule.headers.some((header) => header.key === 'X-Frame-Options')
    )

    expect(globalSecurityRule?.source).toBe('/((?!__/auth/|__/firebase/).*)')
  })
})
