import axios from 'axios'

export interface FieldErrorItem {
  code?: string
  message: string
  param?: string
}

export interface AllauthFlow {
  id: string
  is_pending?: boolean
  types?: string[]
  providers?: string[]
}

export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: Record<string, string>
  readonly retryAfterSeconds: number | null
  readonly codes: string[]
  readonly flows: AllauthFlow[]
  readonly isAuthenticated: boolean
  readonly isReauthRequired: boolean
  readonly isRateLimited: boolean
  readonly raw: unknown

  constructor(options: {
    message: string
    status: number
    fieldErrors?: Record<string, string>
    retryAfterSeconds?: number | null
    codes?: string[]
    flows?: AllauthFlow[]
    isAuthenticated?: boolean
    raw?: unknown
  }) {
    super(options.message)
    this.name = 'ApiError'
    this.status = options.status
    this.fieldErrors = options.fieldErrors ?? {}
    this.retryAfterSeconds = options.retryAfterSeconds ?? null
    this.codes = options.codes ?? []
    this.flows = options.flows ?? []
    this.isAuthenticated = options.isAuthenticated ?? false
    this.isReauthRequired =
      options.status === 401 &&
      Boolean(options.isAuthenticated) &&
      (options.flows ?? []).some((flow) => flow.id === 'reauthenticate')
    this.isRateLimited = options.status === 429
    this.raw = options.raw
  }
}

function parseRetryAfter(headerValue: unknown, message?: string): number | null {
  if (typeof headerValue === 'string' && /^\d+$/.test(headerValue.trim())) {
    return Number.parseInt(headerValue.trim(), 10)
  }
  if (typeof headerValue === 'number' && Number.isFinite(headerValue)) {
    return Math.ceil(headerValue)
  }
  if (message) {
    const match = message.match(/(\d+)\s*second/i)
    if (match) {
      return Number.parseInt(match[1], 10)
    }
  }
  return null
}

function extractFlows(data: Record<string, unknown>): AllauthFlow[] {
  const nested = data.data
  if (
    nested &&
    typeof nested === 'object' &&
    Array.isArray((nested as Record<string, unknown>).flows)
  ) {
    return (nested as Record<string, unknown>).flows as AllauthFlow[]
  }
  return []
}

function extractIsAuthenticated(data: Record<string, unknown>): boolean {
  const meta = data.meta
  if (meta && typeof meta === 'object') {
    return Boolean((meta as Record<string, unknown>).is_authenticated)
  }
  return false
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (!axios.isAxiosError(error)) {
    return new ApiError({
      message:
        error instanceof Error ? error.message : 'An unexpected error occurred.',
      status: 0,
      raw: error,
    })
  }

  const status = error.response?.status ?? 0
  const data = error.response?.data
  const retryAfterHeader = error.response?.headers?.['retry-after']

  if (!error.response) {
    return new ApiError({
      message: 'Unable to reach the server. Check your connection and try again.',
      status: 0,
      raw: error,
    })
  }

  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    const flows = extractFlows(record)
    const isAuthenticated = extractIsAuthenticated(record)

    // 1. django-allauth Headless error shape: { status, errors: [{ message, code, param }] }
    if (Array.isArray(record.errors) && record.errors.length > 0) {
      const fieldErrors: Record<string, string> = {}
      const codes: string[] = []
      const messages: string[] = []

      for (const item of record.errors as FieldErrorItem[]) {
        if (!item || typeof item !== 'object') continue
        const msg = String(item.message ?? 'Invalid input.')
        if (item.code) codes.push(item.code)
        if (item.param) {
          if (!fieldErrors[item.param]) {
            fieldErrors[item.param] = msg
          }
        } else {
          messages.push(msg)
        }
      }

      const fallbackMessage =
        messages[0] ??
        Object.values(fieldErrors)[0] ??
        'Please review the highlighted fields.'

      return new ApiError({
        message: fallbackMessage,
        status,
        fieldErrors,
        codes,
        flows,
        isAuthenticated,
        retryAfterSeconds: parseRetryAfter(retryAfterHeader, fallbackMessage),
        raw: data,
      })
    }

    // 2. Allauth pending flow 401 (e.g. reauthenticate or verify_email)
    if (status === 401 && flows.length > 0) {
      const hasReauth = flows.some((f) => f.id === 'reauthenticate')
      const hasPendingVerify = flows.some(
        (f) => f.id === 'verify_email' && f.is_pending,
      )
      const flowMessage = hasReauth
        ? 'Please confirm your password to continue.'
        : hasPendingVerify
          ? 'Please verify your email address to continue.'
          : 'Authentication required.'

      return new ApiError({
        message: flowMessage,
        status,
        flows,
        isAuthenticated,
        raw: data,
      })
    }

    // 3. DRF detail message: { detail: "..." }
    if (typeof record.detail === 'string') {
      return new ApiError({
        message: record.detail,
        status,
        flows,
        isAuthenticated,
        retryAfterSeconds: parseRetryAfter(retryAfterHeader, record.detail),
        raw: data,
      })
    }

    // 4. DRF field validation map: { field_name: ["error"] }
    const fieldErrors: Record<string, string> = {}
    for (const [key, value] of Object.entries(record)) {
      if (key === 'status' || key === 'meta' || key === 'data') continue
      if (Array.isArray(value) && value.length > 0) {
        fieldErrors[key] = String(value[0])
      } else if (typeof value === 'string') {
        fieldErrors[key] = value
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      const firstMessage = Object.values(fieldErrors)[0]
      return new ApiError({
        message: firstMessage,
        status,
        fieldErrors,
        retryAfterSeconds: parseRetryAfter(retryAfterHeader, firstMessage),
        raw: data,
      })
    }
  }

  const defaultMessage =
    status === 429
      ? 'Too many requests. Please wait a moment and try again.'
      : status >= 500
        ? 'Something went wrong on the server. Please try again shortly.'
        : 'Request failed. Please try again.'

  return new ApiError({
    message: defaultMessage,
    status,
    retryAfterSeconds: parseRetryAfter(retryAfterHeader),
    raw: data,
  })
}

export function isReauthRequiredError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.isReauthRequired
  }
  return normalizeApiError(error).isReauthRequired
}
