export type UserRole = 'ADMIN'

export type WhatsappConnectionStatus = 'DISCONNECTED' | 'CONNECTED'

export type LoginAuditResult = 'SUCCESS' | 'DENIED'

export interface AllowedEmail {
  email: string
  active: boolean
}

export interface UserWhatsappConfig {
  status: WhatsappConnectionStatus
  phone: string | null
  connectedAt: string | null
}

export interface UserPreferences {
  currency: 'COP'
  reminderDaysBefore: number
}

export interface UserProfile {
  uid: string
  email: string
  displayName: string | null
  photoURL: string | null
  role: UserRole
  createdAt: string
  updatedAt: string
  whatsappConfig: UserWhatsappConfig
  preferences: UserPreferences
  isDemo?: boolean
  expiresAt?: string | null
}

export interface SessionUser {
  uid: string
  name: string
  email: string
  avatar: string
  isDemo?: boolean
}

export interface VerifiedIdentity {
  uid: string
  email?: string
  name?: string
  picture?: string
  isAnonymous?: boolean
}

export const DEMO_USER_NAME = 'Visitante Demo'
export const DEMO_USER_EMAIL = 'demo@aldia.app'
export const DEMO_SESSION_TTL_MS = 24 * 60 * 60 * 1000

export interface LoginAuditEntry {
  uid: string
  email: string
  result: LoginAuditResult
  ip?: string
  userAgent?: string
  retentionDays?: number
}

export const DEFAULT_LOGIN_AUDIT_RETENTION_DAYS = 90

export const DEFAULT_USER_PROFILE_POLICY: {
  role: UserRole
  whatsappConfig: UserWhatsappConfig
  preferences: UserPreferences
} = {
  role: 'ADMIN',
  whatsappConfig: {
    status: 'DISCONNECTED',
    phone: null,
    connectedAt: null,
  },
  preferences: {
    currency: 'COP',
    reminderDaysBefore: 3,
  },
}

export type AuthDomainErrorCode =
  'INVALID_TOKEN' | 'MISSING_EMAIL' | 'UNAUTHORIZED_EMAIL'

export class AuthDomainError extends Error {
  readonly code: AuthDomainErrorCode
  readonly providerCode?: string

  constructor(
    code: AuthDomainErrorCode,
    message: string,
    providerCode?: string
  ) {
    super(message)
    this.name = 'AuthDomainError'
    this.code = code
    this.providerCode = providerCode
  }
}

export const DEFAULT_GOOGLE_PHOTO_SIZE = 256

/**
 * Normalizes an email address to trimmed lowercase form, returning null if empty.
 */
export function normalizeEmail(
  email: string | null | undefined
): string | null {
  const normalized = email?.trim().toLowerCase()
  return normalized ? normalized : null
}

/**
 * Normalizes a user profile photo URL:
 * - Returns `null` for nullish, empty, whitespace-only, or invalid URLs.
 * - Upgrades Google profile image size parameters (`=s96-c` -> `=s256-c`,
 *   `=s96` -> `=s256-c`, `?sz=50` -> `?sz=256`, or appends `=s256-c` when omitted).
 * - Preserves other valid HTTP(S) URLs trimmed as-is.
 */
export function normalizeGooglePhotoUrl(
  photoUrl: string | null | undefined,
  size: number = DEFAULT_GOOGLE_PHOTO_SIZE
): string | null {
  const trimmed = photoUrl?.trim()
  if (!trimmed) {
    return null
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null
  }

  const safeSize =
    Number.isFinite(size) && size > 0
      ? Math.floor(size)
      : DEFAULT_GOOGLE_PHOTO_SIZE
  const hostname = parsed.hostname.toLowerCase()
  const isGooglePhotoHost =
    hostname === 'googleusercontent.com' ||
    hostname.endsWith('.googleusercontent.com')

  if (!isGooglePhotoHost) {
    return trimmed
  }

  if (parsed.searchParams.has('sz')) {
    parsed.searchParams.set('sz', String(safeSize))
    return parsed.toString()
  }

  if (/=s\d+-c(?=-|$)/.test(parsed.pathname)) {
    parsed.pathname = parsed.pathname.replace(
      /=s\d+-c(?=-|$)/,
      `=s${safeSize}-c`
    )
    return parsed.toString()
  }

  if (/=s\d+(?=-|$)/.test(parsed.pathname)) {
    parsed.pathname = parsed.pathname.replace(/=s\d+(?=-|$)/, `=s${safeSize}-c`)
    return parsed.toString()
  }

  const lastSegment = parsed.pathname.split('/').pop() ?? ''
  if (lastSegment && !lastSegment.includes('=')) {
    parsed.pathname = `${parsed.pathname}=s${safeSize}-c`
  }

  return parsed.toString()
}

/**
 * Evaluates the allowlist invariant: the document must exist and have `active === true`.
 */
export function isEmailAllowed(entry: AllowedEmail | null): boolean {
  return entry !== null && entry.active === true
}

/**
 * Builds the default initial user profile using domain-level policies.
 */
export function buildInitialUserProfile(
  identity: {
    uid: string
    email: string
    displayName: string | null
    photoURL: string | null
  },
  nowIso: string = new Date().toISOString()
): UserProfile {
  return {
    uid: identity.uid,
    email: identity.email,
    displayName: identity.displayName,
    photoURL: normalizeGooglePhotoUrl(identity.photoURL),
    role: DEFAULT_USER_PROFILE_POLICY.role,
    createdAt: nowIso,
    updatedAt: nowIso,
    whatsappConfig: { ...DEFAULT_USER_PROFILE_POLICY.whatsappConfig },
    preferences: { ...DEFAULT_USER_PROFILE_POLICY.preferences },
  }
}
