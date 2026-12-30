import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../../../app/query-client'
import { ApiError } from '../../../lib/http/errors'
import { SignupPage } from '../pages/SignupPage'
import { LoginPage } from '../pages/LoginPage'
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage'
import { ResetPasswordPage } from '../pages/ResetPasswordPage'
import { VerifyEmailConfirmPage } from '../pages/VerifyEmailConfirmPage'
import * as authApi from '../api/authApi'

vi.mock('../api/authApi', () => ({
  bootstrapSession: vi.fn(),
  getSession: vi.fn(),
  signup: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  getEmailVerificationInfo: vi.fn(),
  confirmEmailVerification: vi.fn(),
  resendVerificationEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  validatePasswordResetKey: vi.fn(),
  confirmPasswordReset: vi.fn(),
  changePassword: vi.fn(),
  reauthenticate: vi.fn(),
  listEmailAddresses: vi.fn(),
  addEmailAddress: vi.fn(),
  requestAccountEmailVerification: vi.fn(),
  markEmailAddressPrimary: vi.fn(),
  deleteEmailAddress: vi.fn(),
}))

function renderWithRouter(ui: React.ReactElement, initialEntries = ['/']) {
  const client = createQueryClient()
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Authentication pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('validates signup fields and submits to pending verification screen', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.signup).mockResolvedValue({
      isAuthenticated: false,
      user: null,
      flows: [{ id: 'verify_email', is_pending: true }],
    })

    renderWithRouter(
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-email" element={<div>Verify pending screen</div>} />
      </Routes>,
      ['/signup'],
    )

    // Submit empty form to trigger validation errors
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByText(/first name is required/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/first name/i), 'Aarav')
    await user.type(screen.getByLabelText(/last name/i), 'Gurung')
    await user.type(screen.getByLabelText(/email address/i), 'aarav@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass#2026')
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass#2026')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(authApi.signup).toHaveBeenCalledTimes(1)
      expect(vi.mocked(authApi.signup).mock.calls[0][0]).toEqual({
        first_name: 'Aarav',
        last_name: 'Gurung',
        email: 'aarav@example.com',
        password: 'StrongPass#2026',
      })
    })
    expect(await screen.findByText('Verify pending screen')).toBeInTheDocument()
  })

  it('handles invalid credentials and unverified accounts on login', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.login).mockRejectedValueOnce(
      new ApiError({
        message: 'The email address and/or password you specified are not correct.',
        status: 400,
      }),
    )

    renderWithRouter(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      ['/login'],
    )

    await user.type(screen.getByLabelText(/email address/i), 'bad@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText(/not correct/i)).toBeInTheDocument()

    // Now simulate unverified account pending flow
    vi.mocked(authApi.login).mockResolvedValueOnce({
      isAuthenticated: false,
      user: null,
      flows: [{ id: 'verify_email', is_pending: true }],
    })
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText(/email verification required/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /resend verification email/i })).toBeInTheDocument()
  })

  it('shows generic confirmation after forgot password submission', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.requestPasswordReset).mockResolvedValue(undefined)

    renderWithRouter(
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Routes>,
      ['/forgot-password'],
    )

    await user.type(screen.getByLabelText(/email address/i), 'anyone@example.com')
    await user.click(screen.getByRole('button', { name: /send reset link/i }))

    expect(
      await screen.findByText(/if a farmbridge account exists for/i),
    ).toBeInTheDocument()
  })

  it('renders expired state when password reset key is invalid', async () => {
    vi.mocked(authApi.validatePasswordResetKey).mockRejectedValueOnce(
      new ApiError({ message: 'Password reset link is invalid or expired.', status: 400 }),
    )

    renderWithRouter(
      <Routes>
        <Route path="/reset-password/:key" element={<ResetPasswordPage />} />
      </Routes>,
      ['/reset-password/bad-key'],
    )

    expect(await screen.findByText(/reset link expired/i)).toBeInTheDocument()
    expect(screen.getByText(/password reset link is invalid or expired/i)).toBeInTheDocument()
  })

  it('validates and submits a new password when reset key is valid', async () => {
    const user = userEvent.setup()
    vi.mocked(authApi.validatePasswordResetKey).mockResolvedValueOnce({
      user: {
        id: '11111111-1111-1111-1111-111111111111',
        display: 'Aarav Gurung',
        email: 'aarav@example.com',
        first_name: 'Aarav',
        last_name: 'Gurung',
        account_status: 'active',
        is_email_verified: true,
        has_usable_password: true,
      },
    })
    vi.mocked(authApi.confirmPasswordReset).mockResolvedValueOnce(undefined)

    renderWithRouter(
      <Routes>
        <Route path="/reset-password/:key" element={<ResetPasswordPage />} />
        <Route path="/login" element={<div>Login after reset</div>} />
      </Routes>,
      ['/reset-password/valid-key'],
    )

    const newPasswordInput = await screen.findByLabelText(/^new password$/i)
    await user.type(newPasswordInput, 'FreshStrong#2027')
    await user.type(screen.getByLabelText(/confirm new password/i), 'FreshStrong#2027')
    await user.click(screen.getByRole('button', { name: /reset password/i }))

    await waitFor(() => {
      expect(authApi.confirmPasswordReset).toHaveBeenCalledTimes(1)
      expect(vi.mocked(authApi.confirmPasswordReset).mock.calls[0][0]).toEqual({
        key: 'valid-key',
        password: 'FreshStrong#2027',
      })
    })
    expect(await screen.findByText('Login after reset')).toBeInTheDocument()
  })

  it('renders email verified success state when confirmation completes unauthenticated', async () => {
    vi.mocked(authApi.getEmailVerificationInfo).mockResolvedValueOnce({
      email: 'verified@example.com',
      user: {
        id: '11111111-1111-1111-1111-111111111111',
        display: 'Aarav Gurung',
        email: 'verified@example.com',
        first_name: 'Aarav',
        last_name: 'Gurung',
        account_status: 'active',
        is_email_verified: false,
        has_usable_password: true,
      },
    })
    vi.mocked(authApi.confirmEmailVerification).mockResolvedValueOnce({
      isAuthenticated: false,
      user: null,
      flows: [{ id: 'login' }],
    })

    renderWithRouter(
      <Routes>
        <Route path="/verify-email/:key" element={<VerifyEmailConfirmPage />} />
      </Routes>,
      ['/verify-email/valid-key'],
    )

    expect(await screen.findByText('Email verified')).toBeInTheDocument()
    expect(screen.getByText(/verified@example.com/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /continue to sign in/i })).toBeInTheDocument()
    expect(screen.queryByText(/verification failed/i)).not.toBeInTheDocument()
  })

  it('handles invalid email verification confirmation states', async () => {
    vi.mocked(authApi.getEmailVerificationInfo).mockRejectedValueOnce(
      new ApiError({ message: 'Invalid or expired confirmation key.', status: 400 }),
    )

    renderWithRouter(
      <Routes>
        <Route path="/verify-email/:key" element={<VerifyEmailConfirmPage />} />
      </Routes>,
      ['/verify-email/expired-key'],
    )

    expect(await screen.findByText(/verification failed/i)).toBeInTheDocument()
    expect(screen.getByText(/invalid or expired confirmation key/i)).toBeInTheDocument()
  })
})
