import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type UserCredential,
} from 'firebase/auth'

import { auth, googleProvider } from '@/lib/firebase'

const GOOGLE_REDIRECT_PENDING_KEY = 'aldia_google_redirect_pending'

const POPUP_FALLBACK_ERROR_CODES = new Set([
  'auth/popup-blocked',
  'auth/cancelled-popup-request',
  'auth/operation-not-supported-in-this-environment',
])

const redirectPendingListeners = new Set<() => void>()

let inFlightRedirectResult: Promise<UserCredential | null> | null = null

function notifyRedirectPendingListeners() {
  for (const listener of redirectPendingListeners) {
    listener()
  }
}

export function shouldFallbackToRedirect(error: unknown): boolean {
  const code = (error as { code?: string })?.code
  return typeof code === 'string' && POPUP_FALLBACK_ERROR_CODES.has(code)
}

export function setGoogleRedirectPending(pending: boolean): void {
  try {
    if (pending) {
      window.sessionStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, '1')
    } else {
      window.sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY)
    }
  } catch {
    // Ignore storage restrictions in private or embedded browsers
  }

  notifyRedirectPendingListeners()
}

export function hasGoogleRedirectPending(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  try {
    return window.sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY) === '1'
  } catch {
    return false
  }
}

export function subscribeGoogleRedirectPending(
  listener: () => void
): () => void {
  redirectPendingListeners.add(listener)
  return () => {
    redirectPendingListeners.delete(listener)
  }
}

/**
 * Initiates Google sign-in using `signInWithPopup` as the primary method.
 * Automatically falls back to `signInWithRedirect` when browser blockers or
 * extensions (e.g. AdBlock Plus) trigger `auth/popup-blocked` or
 * `auth/cancelled-popup-request`, returning `null` while the tab navigates.
 */
export async function signInWithGoogle(): Promise<UserCredential | null> {
  try {
    return await signInWithPopup(auth, googleProvider)
  } catch (error) {
    if (shouldFallbackToRedirect(error)) {
      setGoogleRedirectPending(true)
      try {
        await signInWithRedirect(auth, googleProvider)
        return null
      } catch (redirectError) {
        setGoogleRedirectPending(false)
        throw redirectError
      }
    }

    throw error
  }
}

/**
 * Resolves the pending Google redirect authentication result, deduplicating
 * concurrent calls (such as React StrictMode double-mounts).
 */
export function getGoogleRedirectResult(): Promise<UserCredential | null> {
  if (!inFlightRedirectResult) {
    const promise = Promise.resolve(getRedirectResult(auth))
      .then((result) => result ?? null)
      .finally(() => {
        if (inFlightRedirectResult === promise) {
          inFlightRedirectResult = null
        }
      })
    inFlightRedirectResult = promise
  }

  return inFlightRedirectResult
}

export async function signOutGoogleClient(): Promise<void> {
  await signOut(auth).catch(() => {})
}
