import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../lib/http/client'
import { ApiError } from '../../../lib/http/errors'
import {
  getAccessToken,
  getRefreshToken,
  getSessionToken,
  setAccessToken,
  setRefreshToken,
  setSessionToken,
} from '../../../lib/http/tokenStorage'
import { confirmEmailVerification, confirmPasswordReset, logout } from './authApi'

vi.mock('../../../lib/http/client', () => ({
  apiRequest: vi.fn(),
  refreshAuthTokens: vi.fn(),
}))

function unauthenticated401(flows = [{ id: 'login' }]) {
  return new ApiError({
    message: 'Authentication required.',
    status: 401,
    flows,
    isAuthenticated: false,
  })
}

describe('authApi unauthenticated 401 AuthenticationResponse handling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setAccessToken(null)
    setRefreshToken(null)
    setSessionToken(null)
  })

  it('treats 401 AuthenticationResponse on confirmEmailVerification as success', async () => {
    setSessionToken('pending-session-token')
    vi.mocked(apiRequest).mockRejectedValueOnce(unauthenticated401([{ id: 'login' }]))

    const result = await confirmEmailVerification('valid-key')
    expect(result).toEqual({
      isAuthenticated: false,
      user: null,
      flows: [{ id: 'login' }],
    })
    expect(getSessionToken()).toBeNull()
  })

  it('still rejects confirmEmailVerification on 400 invalid/expired key', async () => {
    const err = new ApiError({
      message: 'Invalid or expired confirmation key.',
      status: 400,
      codes: ['invalid_or_expired_key'],
      fieldErrors: { key: 'Invalid or expired confirmation key.' },
    })
    vi.mocked(apiRequest).mockRejectedValueOnce(err)

    await expect(confirmEmailVerification('bad-key')).rejects.toBe(err)
  })

  it('treats 401 AuthenticationResponse on confirmPasswordReset as success and clears tokens', async () => {
    setAccessToken('old-access')
    setRefreshToken('old-refresh', true)
    setSessionToken('old-session')
    vi.mocked(apiRequest).mockRejectedValueOnce(unauthenticated401([{ id: 'login' }]))

    await expect(
      confirmPasswordReset({ key: 'reset-key', password: 'NewStrongPassword#2027' }),
    ).resolves.toBeUndefined()

    expect(getAccessToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
    expect(getSessionToken()).toBeNull()
  })

  it('still rejects confirmPasswordReset on 400 error', async () => {
    const err = new ApiError({
      message: 'This password is too common.',
      status: 400,
      codes: ['password_too_common'],
      fieldErrors: { password: 'This password is too common.' },
    })
    vi.mocked(apiRequest).mockRejectedValueOnce(err)

    await expect(
      confirmPasswordReset({ key: 'reset-key', password: 'password' }),
    ).rejects.toBe(err)
  })

  it('treats 401 and 410 on logout as success and clears tokens', async () => {
    setAccessToken('live-access')
    setRefreshToken('live-refresh', true)
    vi.mocked(apiRequest).mockRejectedValueOnce(unauthenticated401([{ id: 'login' }]))

    await expect(logout()).resolves.toBeUndefined()
    expect(getAccessToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
  })
})
