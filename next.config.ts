import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  serverExternalPackages: ['firebase-admin', 'jwks-rsa', 'web-push'],
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    const firebaseProjectId =
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()

    if (!firebaseProjectId) {
      return []
    }

    const firebaseAuthOrigin = `https://${firebaseProjectId}.firebaseapp.com`

    return [
      {
        source: '/__/auth/:path*',
        destination: `${firebaseAuthOrigin}/__/auth/:path*`,
      },
      {
        source: '/__/firebase/init.json',
        destination: `${firebaseAuthOrigin}/__/firebase/init.json`,
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/((?!__/auth/|__/firebase/).*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self'",
          },
        ],
      },
    ]
  },
  experimental: {
    agentUpgrade: 'security',
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  devIndicators: {
    position: 'top-left',
  },
}

export default nextConfig
