import { describe, expect, it, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../../../app/query-client'
import { AppProviders } from '../../../app/providers/AppProviders'
import { ProtectedRoute } from '../../../app/router/guards'
import { ApiError } from '../../../lib/http/errors'
import {
  getAccessToken,
  notifySessionExpired,
  setAccessToken,
  setRefreshToken,
} from '../../../lib/http/tokenStorage'
import { AccountPage } from '../pages/AccountPage'
import * as profileApi from '../api/profileApi'
import * as authApi from '../../auth/api/authApi'

vi.mock('../api/profileApi', () => ({
  getMe: vi.fn(),
  updateMe: vi.fn(),
  uploadAvatar: vi.fn(),
  deleteAvatar: vi.fn(),
}))

vi.mock('../../auth/api/authApi', () => ({
  bootstrapSession: vi.fn(),
  logout: vi.fn(),
  listEmailAddresses: vi.fn(),
  addEmailAddress: vi.fn(),
  requestAccountEmailVerification: vi.fn(),
  markEmailAddressPrimary: vi.fn(),
  deleteEmailAddress: vi.fn(),
  changePassword: vi.fn(),
  reauthenticate: vi.fn(),
}))

const sampleAccount = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'aarav@example.com',
  first_name: 'Aarav',
  last_name: 'Gurung',
  full_name: 'Aarav Gurung',
  account_status: 'active' as const,
  is_email_verified: true,
  date_joined: '2026-01-01T00:00:00Z',
  last_login: '2026-01-02T00:00:00Z',
  profile: {
    display_name: 'Aarav Gurung',
    bio: 'Pokhara produce supplier',
    avatar_url: null,
    phone_number: '+9779846000000',
    date_of_birth: null,
    gender: '' as const,
    country: 'NP',
    preferred_language: 'en' as const,
    timezone: 'Asia/Kathmandu',
    province: 'gandaki' as const,
    district: 'Kaski',
    municipality: 'Pokhara Metropolitan City',
    updated_at: '2026-01-02T00:00:00Z',
  },
}

const sampleSession = {
  isAuthenticated: true,
  user: {
    id: sampleAccount.id,
    display: sampleAccount.full_name,
    email: sampleAccount.email,
    first_name: sampleAccount.first_name,
    last_name: sampleAccount.last_name,
    account_status: 'active' as const,
    is_email_verified: true,
    has_usable_password: true,
  },
  flows: [],
}

describe('ProtectedRoute and AccountPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('redirects unauthenticated users to /login', async () => {
    const client = createQueryClient()
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/account']}>
          <Routes>
            <Route path="/login" element={<div>Login page</div>} />
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <div>Private account</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })

  it('renders account overview and supports logout redirect', async () => {
    const user = userEvent.setup()
    vi.mocked(profileApi.getMe).mockResolvedValue(sampleAccount)
    vi.mocked(authApi.listEmailAddresses).mockResolvedValue([
      { email: 'aarav@example.com', primary: true, verified: true },
    ])
    vi.mocked(authApi.logout).mockResolvedValue(undefined)

    setAccessToken('live-access-token')
    setRefreshToken('live-refresh-token', true)

    const client = createQueryClient()
    client.setQueryData(['auth', 'session'], sampleSession)

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/account']}>
          <Routes>
            <Route path="/account" element={<AccountPage />} />
            <Route path="/login" element={<div>Signed out login</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Email verified')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Pokhara Metropolitan City')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /sign out/i }))
    expect(await screen.findByText('Signed out login')).toBeInTheDocument()
    expect(authApi.logout).toHaveBeenCalledTimes(1)
  })

  it('opens reauthentication modal when adding email requires step-up auth', async () => {
    const user = userEvent.setup()
    vi.mocked(profileApi.getMe).mockResolvedValue(sampleAccount)
    vi.mocked(authApi.listEmailAddresses).mockResolvedValue([
      { email: 'aarav@example.com', primary: true, verified: true },
    ])
    vi.mocked(authApi.addEmailAddress)
      .mockRejectedValueOnce(
        new ApiError({
          message: 'Please confirm your password to continue.',
          status: 401,
          isAuthenticated: true,
          flows: [{ id: 'reauthenticate', types: ['password'] }],
        }),
      )
      .mockResolvedValueOnce([
        { email: 'aarav@example.com', primary: true, verified: true },
        { email: 'secondary@example.com', primary: false, verified: false },
      ])
    vi.mocked(authApi.reauthenticate).mockResolvedValueOnce(sampleSession)

    const client = createQueryClient()
    client.setQueryData(['auth', 'session'], sampleSession)

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/account']}>
          <AccountPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    await user.click(await screen.findByRole('tab', { name: /email addresses/i }))
    await user.type(await screen.findByLabelText(/new email address/i), 'secondary@example.com')
    await user.click(screen.getByRole('button', { name: /add email/i }))

    // Reauthentication modal appears
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/current password/i), 'StrongPass#2026')
    await user.click(screen.getByRole('button', { name: /verify & continue/i }))

    await waitFor(() => {
      expect(authApi.reauthenticate).toHaveBeenCalledTimes(1)
      expect(authApi.addEmailAddress).toHaveBeenCalledTimes(2)
    })
    expect(await screen.findByText(/verification email sent to secondary@example.com/i)).toBeInTheDocument()
  })

  it('clears query session when session-expired event fires', async () => {
    setAccessToken('expired-token')
    vi.mocked(authApi.bootstrapSession).mockResolvedValue(sampleSession)

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/account']}>
          <Routes>
            <Route path="/login" element={<div>Expired redirect</div>} />
            <Route
              path="/account"
              element={
                <ProtectedRoute>
                  <div>Protected content</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    )

    expect(await screen.findByText('Protected content')).toBeInTheDocument()
    act(() => {
      setAccessToken(null)
      notifySessionExpired()
    })
    expect(await screen.findByText('Expired redirect')).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
  })
})
