import {
  AuthDomainError,
  DEFAULT_LOGIN_AUDIT_RETENTION_DAYS,
  DEMO_SESSION_TTL_MS,
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
  isEmailAllowed,
  normalizeEmail,
  normalizeGooglePhotoUrl,
  type LoginAuditEntry,
  type SessionUser,
  type VerifiedIdentity,
} from '@/features/auth/domain/auth.entity'
import type {
  IAuthRepository,
  IDemoWorkspaceSeeder,
  ILoginAuditRepository,
  ISessionManager,
  ITokenVerifier,
} from '@/features/auth/domain/auth.repository'
import { createSessionPayloadSchema } from '@/features/auth/domain/auth.schemas'

export interface CreateUserSessionInput {
  idToken: unknown
  ip?: string
  userAgent?: string
}

export interface CreateUserSessionDependencies {
  tokenVerifier: ITokenVerifier
  authRepository: IAuthRepository
  loginAuditRepository: ILoginAuditRepository
  sessionManager: ISessionManager
  demoWorkspaceSeeder?: IDemoWorkspaceSeeder
}

export interface CreateUserSessionResult {
  user: SessionUser
  sessionToken: string
}

async function recordAuditBestEffort(
  loginAuditRepository: ILoginAuditRepository,
  entry: LoginAuditEntry
): Promise<void> {
  try {
    await loginAuditRepository.record({
      ...entry,
      retentionDays: entry.retentionDays ?? DEFAULT_LOGIN_AUDIT_RETENTION_DAYS,
    })
  } catch (error) {
    console.error(
      '[createUserSessionUseCase] Failed to write login audit entry:',
      error
    )
  }
}

/**
 * Authenticates an identity token, enforces the server-side email allowlist,
 * synchronizes the user profile, records a login audit event, and issues a session token.
 */
export async function createUserSessionUseCase(
  input: CreateUserSessionInput,
  {
    tokenVerifier,
    authRepository,
    loginAuditRepository,
    sessionManager,
    demoWorkspaceSeeder,
  }: CreateUserSessionDependencies
): Promise<CreateUserSessionResult> {
  const { idToken } = createSessionPayloadSchema.parse({
    idToken: input.idToken,
  })

  let identity: VerifiedIdentity
  try {
    identity = await tokenVerifier.verifyIdToken(idToken)
  } catch (error) {
    const providerCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '') || undefined
        : undefined

    throw new AuthDomainError(
      'INVALID_TOKEN',
      'Unable to verify identity token',
      providerCode
    )
  }

  if (identity.isAnonymous === true) {
    const expiresAt = new Date(Date.now() + DEMO_SESSION_TTL_MS)

    await authRepository.upsertUserProfile({
      uid: identity.uid,
      email: DEMO_USER_EMAIL,
      displayName: DEMO_USER_NAME,
      photoURL: null,
      isDemo: true,
      expiresAt,
    })

    if (demoWorkspaceSeeder) {
      await demoWorkspaceSeeder.seedIfEmpty(identity.uid)
    }

    const demoUser: SessionUser = {
      uid: identity.uid,
      email: DEMO_USER_EMAIL,
      name: DEMO_USER_NAME,
      avatar: '',
      isDemo: true,
    }

    const sessionToken = await sessionManager.createSessionToken(demoUser)

    return {
      user: demoUser,
      sessionToken,
    }
  }

  const email = normalizeEmail(identity.email)
  if (!email) {
    throw new AuthDomainError(
      'MISSING_EMAIL',
      'Verified identity does not have an email address'
    )
  }

  const allowedEmail = await authRepository.findAllowedEmail(email)
  if (!isEmailAllowed(allowedEmail)) {
    await recordAuditBestEffort(loginAuditRepository, {
      uid: identity.uid,
      email,
      result: 'DENIED',
      ip: input.ip,
      userAgent: input.userAgent,
    })

    throw new AuthDomainError(
      'UNAUTHORIZED_EMAIL',
      'Email is not authorized to access this application'
    )
  }

  const normalizedPhotoUrl = normalizeGooglePhotoUrl(identity.picture)

  await authRepository.upsertUserProfile({
    uid: identity.uid,
    email,
    displayName: identity.name ?? null,
    photoURL: normalizedPhotoUrl,
  })

  await recordAuditBestEffort(loginAuditRepository, {
    uid: identity.uid,
    email,
    result: 'SUCCESS',
    ip: input.ip,
    userAgent: input.userAgent,
  })

  const user: SessionUser = {
    uid: identity.uid,
    email,
    name: identity.name ?? '',
    avatar: normalizedPhotoUrl ?? '',
  }

  const sessionToken = await sessionManager.createSessionToken(user)

  return {
    user,
    sessionToken,
  }
}
