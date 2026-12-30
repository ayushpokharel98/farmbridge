import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../../../app/query-client'
import { FarmsDirectoryPage } from '../pages/FarmsDirectoryPage'
import { WorkspacesHubPage } from '../pages/WorkspacesHubPage'
import { AcceptInvitationPage } from '../pages/AcceptInvitationPage'
import { validateImageUpload, MAX_VERIFICATION_DOC_BYTES } from '../schemas/workspaceSchemas'
import * as workspaceApi from '../api/workspaceApi'

vi.mock('../api/workspaceApi', () => ({
  listPublicFarms: vi.fn(),
  getPublicFarm: vi.fn(),
  getMyWorkspacesSummary: vi.fn(),
  acceptInvitationById: vi.fn(),
  declineInvitationById: vi.fn(),
  previewInvitation: vi.fn(),
  acceptInvitationByToken: vi.fn(),
  declineInvitationByToken: vi.fn(),
}))

vi.mock('../../auth/api/authApi', () => ({
  bootstrapSession: vi.fn(),
  logout: vi.fn(),
}))

function renderPage(ui: React.ReactElement, initialEntries = ['/'], authenticated = false) {
  const client = createQueryClient()
  if (authenticated) {
    client.setQueryData(['auth', 'session'], {
      isAuthenticated: true,
      user: {
        id: 'u1',
        display: 'Aarav Gurung',
        email: 'aarav@example.com',
        first_name: 'Aarav',
        last_name: 'Gurung',
        account_status: 'active',
        is_email_verified: true,
        has_usable_password: true,
      },
      flows: [],
    })
  }
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Workspaces & Public Farms features', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders public farms directory with verified badge and approximate location notice', async () => {
    vi.mocked(workspaceApi.listPublicFarms).mockResolvedValueOnce({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 'f1',
          name: 'Hemja Fresh Organics',
          slug: 'hemja-fresh-organics',
          description: 'Organic veggies in Kaski',
          province: 'gandaki',
          province_display: 'Gandaki Province',
          district: 'Kaski',
          municipality: 'Pokhara Metropolitan City',
          ward: 25,
          landmark: 'Near Hemja',
          latitude: 28.27,
          longitude: 83.94,
          is_approximate_location: true,
          show_exact_location: false,
          farm_size_label: '5 ropani',
          primary_focus: 'Tomatoes & Greens',
          logo_url: null,
          cover_url: null,
          verification_status: 'verified',
          is_verified: true,
          verified_at: '2026-12-01T00:00:00Z',
          distance_km: null,
          created_at: '2026-12-01T00:00:00Z',
        },
      ],
    })

    renderPage(<FarmsDirectoryPage />, ['/farms'], false)

    expect(await screen.findByText('Hemja Fresh Organics')).toBeInTheDocument()
    expect(screen.getByText('Verified')).toBeInTheDocument()
    expect(screen.getByText('Approx. area')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('renders Workspaces hub respecting 1-owned-farm cap and showing pending invites', async () => {
    const user = userEvent.setup()
    vi.mocked(workspaceApi.getMyWorkspacesSummary).mockResolvedValue({
      farms: [
        {
          id: 'f1',
          name: 'My Pokhara Farm',
          slug: 'my-pokhara-farm',
          description: '',
          contact_phone: '',
          province: 'gandaki',
          province_display: 'Gandaki Province',
          district: 'Kaski',
          municipality: 'Pokhara Metropolitan City',
          ward: null,
          landmark: '',
          latitude: 28.21,
          longitude: 83.98,
          show_exact_location: true,
          farm_size_label: '',
          primary_focus: '',
          logo_url: null,
          cover_url: null,
          verification_status: 'unverified',
          is_verified: false,
          verified_at: null,
          verification_rejection_reason: '',
          is_active: true,
          my_role: 'owner',
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
      ],
      businesses: [],
      individual_buyer: null,
      pending_invitations: [
        {
          id: 'inv-1',
          workspace_type: 'business',
          workspace_name: 'Lakeside Hotel',
          email: 'aarav@example.com',
          role: 'member',
          role_display: 'Member',
          inviter_name: 'Sita Thapa',
          status: 'pending',
          expires_at: '2027-01-10T00:00:00Z',
          created_at: '2026-12-30T00:00:00Z',
        },
      ],
      can_create_farm: false,
      can_create_business: true,
    })
    vi.mocked(workspaceApi.acceptInvitationById).mockResolvedValueOnce({
      workspace_type: 'business',
      workspace_id: 'b1',
      role: 'member',
    })

    renderPage(<WorkspacesHubPage />, ['/workspaces'], true)

    expect(await screen.findByText('My Pokhara Farm')).toBeInTheDocument()
    // Cap hit -> Create farm button hidden, Create business button shown
    expect(screen.queryByRole('button', { name: /create farm/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create business/i })).toBeInTheDocument()

    // Pending invite banner & accept action
    expect(screen.getByText(/lakeside hotel/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /accept/i }))
    await waitFor(() => {
      expect(workspaceApi.acceptInvitationById).toHaveBeenCalledTimes(1)
    })
  })

  it('rejects PDF uploads in image-only verification validation', () => {
    const pdf = new File(['%PDF-1.4'], 'registration.pdf', { type: 'application/pdf' })
    expect(validateImageUpload(pdf, MAX_VERIFICATION_DOC_BYTES)).toMatch(/jpeg, png, and webp/i)

    const validPng = new File(['png-bytes'], 'front.png', { type: 'image/png' })
    expect(validateImageUpload(validPng, MAX_VERIFICATION_DOC_BYTES)).toBeNull()
  })

  it('shows sign-in CTA preserving next query on invitation page for guests', async () => {
    vi.mocked(workspaceApi.previewInvitation).mockResolvedValueOnce({
      id: 'inv-1',
      workspace_name: 'Hemja Co-op',
      workspace_type: 'farm',
      inviter_name: 'Hari KC',
      masked_email: 't***@example.com',
      role: 'manager',
      role_display: 'Manager',
      status: 'pending',
      is_actionable: true,
      expires_at: '2027-01-10T00:00:00Z',
    })

    renderPage(
      <Routes>
        <Route path="/invitations/:token" element={<AcceptInvitationPage />} />
      </Routes>,
      ['/invitations/raw-tok-123'],
      false,
    )

    expect(await screen.findByText(/join hemja co-op/i)).toBeInTheDocument()
    const signInLink = screen.getByRole('link', { name: /sign in to accept/i })
    expect(signInLink).toHaveAttribute('href', '/login?next=%2Finvitations%2Fraw-tok-123')
  })
})
