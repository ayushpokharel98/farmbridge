/**
 * Token storage strategy for django-allauth Headless App client (RS256 JWT).
 *
 * - Access token: kept strictly in memory (short 5-min TTL).
 * - Refresh token: localStorage when "Remember me" is enabled, otherwise sessionStorage.
 * - Session token (X-Session-Token): sessionStorage for multi-step flows (email verification / reauth).
 */

const REFRESH_TOKEN_KEY = 'farmbridge.auth.refresh_token'
const SESSION_TOKEN_KEY = 'farmbridge.auth.session_token'
const REMEMBER_ME_KEY = 'farmbridge.auth.remember_me'

let accessToken: string | null = null
const sessionExpiredListeners = new Set<() => void>()
const tokenChangedListeners = new Set<() => void>()

function emitTokenChanged() {
  tokenChangedListeners.forEach((listener) => listener())
}

export function getAccessToken(): string | null {
  return accessToken
}

export function setAccessToken(token: string | null): void {
  accessToken = token
  emitTokenChanged()
}

export function getRefreshToken(): string | null {
  return (
    sessionStorage.getItem(REFRESH_TOKEN_KEY) ??
    localStorage.getItem(REFRESH_TOKEN_KEY)
  )
}

export function getRememberMePreference(): boolean {
  return localStorage.getItem(REMEMBER_ME_KEY) === 'true'
}

export function setRefreshToken(token: string | null, rememberMe?: boolean): void {
  if (!token) {
    sessionStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(REMEMBER_ME_KEY)
    emitTokenChanged()
    return
  }

  const shouldPersist =
    rememberMe !== undefined ? rememberMe : getRememberMePreference()

  sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)

  if (shouldPersist) {
    localStorage.setItem(REFRESH_TOKEN_KEY, token)
    localStorage.setItem(REMEMBER_ME_KEY, 'true')
  } else {
    sessionStorage.setItem(REFRESH_TOKEN_KEY, token)
    localStorage.removeItem(REMEMBER_ME_KEY)
  }
  emitTokenChanged()
}

export function getSessionToken(): string | null {
  return sessionStorage.getItem(SESSION_TOKEN_KEY)
}

export function setSessionToken(token: string | null): void {
  if (!token) {
    sessionStorage.removeItem(SESSION_TOKEN_KEY)
  } else {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token)
  }
}

export function clearAllTokens(): void {
  accessToken = null
  sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  sessionStorage.removeItem(SESSION_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(REMEMBER_ME_KEY)
  emitTokenChanged()
}

export function hasStoredSession(): boolean {
  return Boolean(accessToken || getRefreshToken() || getSessionToken())
}

export function subscribeToSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener)
  return () => {
    sessionExpiredListeners.delete(listener)
  }
}

export function notifySessionExpired(): void {
  sessionExpiredListeners.forEach((listener) => listener())
}

export function subscribeToTokenChanges(listener: () => void): () => void {
  tokenChangedListeners.add(listener)
  return () => {
    tokenChangedListeners.delete(listener)
  }
}
