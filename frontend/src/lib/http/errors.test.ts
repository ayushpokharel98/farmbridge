import { describe, expect, it } from 'vitest'
import { AxiosError, AxiosHeaders } from 'axios'
import { isReauthRequiredError, normalizeApiError } from './errors'

function makeAxiosError(status: number, data: unknown, headers: Record<string, string> = {}) {
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    { headers: new AxiosHeaders() },
    {},
    {
      status,
      statusText: 'Error',
      data,
      headers,
      config: { headers: new AxiosHeaders() },
    },
  )
}

describe('normalizeApiError', () => {
  it('parses django-allauth field error arrays', () => {
    const err = makeAxiosError(400, {
      status: 400,
      errors: [
        { message: 'This password is too common.', code: 'password_too_common', param: 'password' },
      ],
    })
    const normalized = normalizeApiError(err)
    expect(normalized.status).toBe(400)
    expect(normalized.fieldErrors.password).toBe('This password is too common.')
    expect(normalized.codes).toContain('password_too_common')
  })

  it('parses DRF detail and 429 retry-after headers', () => {
    const err = makeAxiosError(
      429,
      { detail: 'Too many verification requests. Please try again in 42 seconds.' },
      { 'retry-after': '42' },
    )
    const normalized = normalizeApiError(err)
    expect(normalized.isRateLimited).toBe(true)
    expect(normalized.retryAfterSeconds).toBe(42)
    expect(normalized.message).toContain('Too many verification requests')
  })

  it('detects allauth reauthenticate required responses', () => {
    const err = makeAxiosError(401, {
      status: 401,
      meta: { is_authenticated: true },
      data: { flows: [{ id: 'reauthenticate', types: ['password'] }] },
    })
    const normalized = normalizeApiError(err)
    expect(normalized.isReauthRequired).toBe(true)
    expect(isReauthRequiredError(normalized)).toBe(true)
  })
})
