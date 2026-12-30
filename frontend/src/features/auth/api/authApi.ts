import { apiRequest, refreshAuthTokens } from '../../../lib/http/client'
import { ApiError } from '../../../lib/http/errors'
import {
  clearAllTokens,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
  setSessionToken,
} from '../../../lib/http/tokenStorage'
import type {
  AllauthResponse,
  AuthSessionData,
  EmailAddress,
  PasswordResetKeyInfo,
  SessionState,
  VerifyEmailInfo,
} from '../types/auth.types'

const AUTH_BASE = '/auth/app/v1'

function toSessionState(payload: AllauthResponse<AuthSessionData>): SessionState {
  return {
    isAuthenticated: Boolean(payload.meta?.is_authenticated && payload.data?.user),
    user: payload.data?.user ?? null,
    flows: payload.data?.flows ?? [],
  }
}

function isUnauthenticatedAuthResponse(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status === 401 &&
    !error.isAuthenticated &&
    error.codes.length === 0 &&
    Object.keys(error.fieldErrors).length === 0
  )
}

export async function bootstrapSession(): Promise<SessionState> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    return { isAuthenticated: false, user: null, flows: [] }
  }

  const accessToken = await refreshAuthTokens()
  if (!accessToken) {
    return { isAuthenticated: false, user: null, flows: [] }
  }

  try {
    const payload = await apiRequest<AllauthResponse<AuthSessionData>>({
      method: 'GET',
      url: `${AUTH_BASE}/auth/session`,
    })
    return toSessionState(payload)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      if (error.isAuthenticated) {
        return { isAuthenticated: false, user: null, flows: error.flows }
      }
      clearAllTokens()
    }
    return { isAuthenticated: false, user: null, flows: [] }
  }
}

export async function getSession(): Promise<SessionState> {
  try {
    const payload = await apiRequest<AllauthResponse<AuthSessionData>>({
      method: 'GET',
      url: `${AUTH_BASE}/auth/session`,
    })
    return toSessionState(payload)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { isAuthenticated: false, user: null, flows: error.flows }
    }
    throw error
  }
}

export interface SignupPayload {
  first_name: string
  last_name: string
  email: string
  password: string
}

export async function signup(payload: SignupPayload): Promise<SessionState> {
  try {
    const response = await apiRequest<AllauthResponse<AuthSessionData>>({
      method: 'POST',
      url: `${AUTH_BASE}/auth/signup`,
      data: payload,
      _skipAuthRefresh: true,
    })
    return toSessionState(response)
  } catch (error) {
    // Under mandatory email verification, allauth responds 401 with verify_email flow pending.
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      error.flows.some((flow) => flow.id === 'verify_email' && flow.is_pending)
    ) {
      return {
        isAuthenticated: false,
        user: null,
        flows: error.flows,
      }
    }
    throw error
  }
}

export interface LoginPayload {
  email: string
  password: string
  rememberMe: boolean
}

export async function login(payload: LoginPayload): Promise<SessionState> {
  // Store remember-me preference before token capture happens in the interceptor.
  setRefreshToken(null)
  try {
    const response = await apiRequest<AllauthResponse<AuthSessionData>>({
      method: 'POST',
      url: `${AUTH_BASE}/auth/login`,
      data: {
        email: payload.email,
        password: payload.password,
      },
      _skipAuthRefresh: true,
    })

    if (response.meta?.access_token) {
      setAccessToken(response.meta.access_token)
    }
    if (response.meta?.refresh_token) {
      setRefreshToken(response.meta.refresh_token, payload.rememberMe)
    }

    return toSessionState(response)
  } catch (error) {  
    // Do not retain stray refresh preference on failed login.
    if (error instanceof ApiError && error.status === 401) {
      const pendingVerify = error.flows.some(
        (flow) => flow.id === 'verify_email' && flow.is_pending,
      )
      if (pendingVerify) {
        return { isAuthenticated: false, user: null, flows: error.flows }
      }
    }
    throw error
  }
}

export async function logout(): Promise<void> {
  try {
    await apiRequest({
      method: 'DELETE',
      url: `${AUTH_BASE}/auth/session`,
      _skipAuthRefresh: true,
    })
  } catch (error) {
    if (!(error instanceof ApiError && (error.status === 401 || error.status === 410))) {
      throw error
    }
  } finally {
    clearAllTokens()
  }
}

export async function getEmailVerificationInfo(key: string): Promise<VerifyEmailInfo> {
  const response = await apiRequest<AllauthResponse<VerifyEmailInfo>>({
    method: 'GET',
    url: `${AUTH_BASE}/auth/email/verify`,
    headers: { 'X-Email-Verification-Key': key },
    _skipAuthRefresh: true,
  })
  return response.data
}

export async function confirmEmailVerification(key: string): Promise<SessionState> {
  try {
    const response = await apiRequest<AllauthResponse<AuthSessionData>>({
      method: 'POST',
      url: `${AUTH_BASE}/auth/email/verify`,
      data: { key },
      _skipAuthRefresh: true,
    })
    return toSessionState(response)
  } catch (error) {
    // Under allauth Headless, successful link verification returns 401 AuthenticationResponse
    // when the user is not automatically signed in. Invalid/expired keys return 400.
    if (isUnauthenticatedAuthResponse(error)) {
      setSessionToken(null)
      return {
        isAuthenticated: false,
        user: null,
        flows: error.flows,
      }
    }
    throw error
  }
}

export async function resendVerificationEmail(email: string): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>({
    method: 'POST',
    url: '/users/auth/resend-verification/',
    data: { email },
    _skipAuthRefresh: true,
  })
}

export async function requestPasswordReset(email: string): Promise<void> {
  await apiRequest({
    method: 'POST',
    url: `${AUTH_BASE}/auth/password/request`,
    data: { email },
    _skipAuthRefresh: true,
  })
}

export async function validatePasswordResetKey(
  key: string,
): Promise<PasswordResetKeyInfo> {
  const response = await apiRequest<AllauthResponse<PasswordResetKeyInfo>>({
    method: 'GET',
    url: `${AUTH_BASE}/auth/password/reset`,
    headers: { 'X-Password-Reset-Key': key },
    _skipAuthRefresh: true,
  })
  return response.data
}

export async function confirmPasswordReset(payload: {
  key: string
  password: string
}): Promise<void> {
  try {
    await apiRequest({
      method: 'POST',
      url: `${AUTH_BASE}/auth/password/reset`,
      data: payload,
      _skipAuthRefresh: true,
    })
  } catch (error) {
    // Successful password reset leaves the user signed out and responds 401 AuthenticationResponse.
    if (!isUnauthenticatedAuthResponse(error)) {
      throw error
    }
  }
  clearAllTokens()
}

export async function changePassword(payload: {
  current_password: string
  new_password: string
}): Promise<void> {
  await apiRequest({
    method: 'POST',
    url: `${AUTH_BASE}/account/password/change`,
    data: payload,
  })
}

export async function reauthenticate(password: string): Promise<SessionState> {
  const response = await apiRequest<AllauthResponse<AuthSessionData>>({
    method: 'POST',
    url: `${AUTH_BASE}/auth/reauthenticate`,
    data: { password },
    _skipAuthRefresh: true,
  })
  return toSessionState(response)
}

export async function listEmailAddresses(): Promise<EmailAddress[]> {
  const response = await apiRequest<AllauthResponse<EmailAddress[]>>({
    method: 'GET',
    url: `${AUTH_BASE}/account/email`,
  })
  return response.data
}

export async function addEmailAddress(email: string): Promise<EmailAddress[]> {
  const response = await apiRequest<AllauthResponse<EmailAddress[]>>({
    method: 'POST',
    url: `${AUTH_BASE}/account/email`,
    data: { email },
  })
  return response.data
}

export async function requestAccountEmailVerification(
  email: string,
): Promise<{ verification_sent: boolean }> {
  const response = await apiRequest<AllauthResponse<{ verification_sent?: boolean }>>({
    method: 'PUT',
    url: `${AUTH_BASE}/account/email`,
    data: { email },
  })
  return { verification_sent: Boolean(response.data?.verification_sent ?? true) }
}

export async function markEmailAddressPrimary(email: string): Promise<EmailAddress[]> {
  const response = await apiRequest<AllauthResponse<EmailAddress[]>>({
    method: 'PATCH',
    url: `${AUTH_BASE}/account/email`,
    data: { email, primary: true },
  })
  return response.data
}

export async function deleteEmailAddress(email: string): Promise<EmailAddress[]> {
  const response = await apiRequest<AllauthResponse<EmailAddress[]>>({
    method: 'DELETE',
    url: `${AUTH_BASE}/account/email`,
    data: { email },
  })
  return response.data
}
