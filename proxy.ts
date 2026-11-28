import type { NextRequest } from 'next/server'

import { guard } from '@/lib/proxy/guard'

export async function proxy(request: NextRequest) {
  return guard(request)
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|icons/|sitemap.xml|robots.txt).*)',
  ],
}
