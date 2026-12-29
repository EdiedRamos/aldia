import type { NextRequest } from 'next/server'

import { guard } from '@/lib/proxy/guard'

export async function proxy(request: NextRequest) {
  return guard(request)
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|__/auth/|__/firebase/|favicon.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|sw\\.js|icons/|sitemap.xml|robots.txt).*)',
  ],
}
