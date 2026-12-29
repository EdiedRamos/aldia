import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { describe, expect, it } from 'vitest'

import { config } from '@/proxy'

describe('proxy matcher', () => {
  it.each([
    '/',
    '/login',
    '/privacy',
    '/terms',
    '/dashboard',
    '/dashboard/loans',
  ])('runs on %s', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
  })

  it.each([
    '/api/auth/session',
    '/api/auth/logout',
    '/_next/static/chunk.js',
    '/_next/image',
    '/__/auth/handler',
    '/__/auth/iframe',
    '/__/firebase/init.json',
    '/favicon.ico',
    '/icon.svg',
    '/apple-icon.png',
    '/manifest.webmanifest',
    '/sw.js',
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png',
    '/robots.txt',
    '/sitemap.xml',
  ])('does not run on %s', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false)
  })
})
