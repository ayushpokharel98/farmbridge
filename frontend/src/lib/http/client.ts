import axios, {
  AxiosHeaders,
  type AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios'
import { normalizeApiError } from './errors'
import {
  clearAllTokens,
  getAccessToken,
  getRefreshToken,
  getSessionToken,
  notifySessionExpired,
  setAccessToken,
  setRefreshToken,
  setSessionToken,
} from './tokenStorage'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api'

declare module 'axios' {
  interface AxiosRequestConfig {
    _retry?: boolean
    _skipAuthRefresh?: boolean
  }
}

export const httpClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

interface AllauthTokenMeta {
  access_token?: string
  refresh_token?: string
  session_token?: string
}

function captureAllauthTokens(payload: unknown): void {
  if (!payload || typeof payload !== 'object') return
  const meta = (payload as { meta?: AllauthTokenMeta }).meta
  if (!meta || typeof meta !== 'object') return

  if (typeof meta.access_token === 'string' && meta.access_token) {
    setAccessToken(meta.access_token)
  }
  if (typeof meta.refresh_token === 'string' && meta.refresh_token) {
    setRefreshToken(meta.refresh_token)
  }
  if (typeof meta.session_token === 'string' && meta.session_token) {
    setSessionToken(meta.session_token)
  }
}

function isAllauthPendingFlowResponse(error: AxiosError): boolean {
  const data = error.response?.data
  if (!data || typeof data !== 'object') return false
  const record = data as {
    meta?: { is_authenticated?: boolean }
    data?: { flows?: Array<{ id?: string; is_pending?: boolean }> }
  }
  const flows = record.data?.flows
  if (!Array.isArray(flows) || flows.length === 0) return false
  // Reauthentication (authenticated user) or pending verify_email must never trigger token refresh.
  if (record.meta?.is_authenticated) return true
  if (flows.some((flow) => flow.id === 'verify_email' && flow.is_pending)) {
    return true
  }
  return false
}

let inflightRefresh: Promise<string | null> | null = null

export async function refreshAuthTokens(): Promise<string | null> {
  if (inflightRefresh) {
    return inflightRefresh
  }

  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    return null
  }

  inflightRefresh = (async () => {
    try {
      const response = await refreshClient.post<{
        data?: { access_token?: string; refresh_token?: string }
      }>('/auth/app/v1/tokens/refresh', {
        refresh_token: refreshToken,
      })

      const tokens = response.data?.data
      const nextAccess = tokens?.access_token
      const nextRefresh = tokens?.refresh_token

      if (!nextAccess) {
        clearAllTokens()
        notifySessionExpired()
        return null
      }

      setAccessToken(nextAccess)
      if (nextRefresh) {
        setRefreshToken(nextRefresh)
      }
      return nextAccess
    } catch {
      clearAllTokens()
      notifySessionExpired()
      return null
    } finally {
      inflightRefresh = null
    }
  })()

  return inflightRefresh
}

httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const accessToken = getAccessToken()
  const sessionToken = getSessionToken()

  config.headers = AxiosHeaders.from(config.headers)

  if (accessToken && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${accessToken}`)
  }

  const requestUrl = config.url ?? ''
  if (sessionToken && requestUrl.includes('/auth/app/v1/')) {
    config.headers.set('X-Session-Token', sessionToken)
  }

  return config
})

httpClient.interceptors.response.use(
  (response) => {
    captureAllauthTokens(response.data)
    return response
  },
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) {
      return Promise.reject(normalizeApiError(error))
    }

    // Even error responses from allauth (e.g. 401 with pending verify_email) carry session tokens.
    captureAllauthTokens(error.response?.data)

    const originalRequest = error.config
    const status = error.response?.status

    const shouldAttemptRefresh =
      status === 401 &&
      Boolean(originalRequest) &&
      !originalRequest?._retry &&
      !originalRequest?._skipAuthRefresh &&
      !originalRequest?.url?.includes('/tokens/refresh') &&
      Boolean(getRefreshToken()) &&
      !isAllauthPendingFlowResponse(error)

    if (shouldAttemptRefresh && originalRequest) {
      originalRequest._retry = true
      const previousToken = originalRequest.headers?.Authorization
      const currentToken = getAccessToken()

      let nextToken: string | null
      if (currentToken && previousToken !== `Bearer ${currentToken}`) {
        nextToken = currentToken
      } else {
        nextToken = await refreshAuthTokens()
      }

      if (nextToken) {
        originalRequest.headers = AxiosHeaders.from(originalRequest.headers)
        originalRequest.headers.set('Authorization', `Bearer ${nextToken}`)
        return httpClient.request(originalRequest)
      }
    }

    return Promise.reject(normalizeApiError(error))
  },
)

export async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await httpClient.request<T>(config)
  return response.data
}
