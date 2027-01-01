import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '../../../app/query-client'
import { HomeRedirect } from '../../../app/router/guards'
import { MarketplacePage } from '../pages/MarketplacePage'
import { ListingDetailPage } from '../pages/ListingDetailPage'
import { CreateFarmListingPage } from '../pages/FarmListingPages'
import { FarmListingsSection } from '../components/FarmListingsSection'
import * as catalogApi from '../api/catalogApi'
import * as workspaceApi from '../../workspaces/api/workspaceApi'
import type { Category, ManageListing, PublicListingDetail } from '../types/catalog.types'

vi.mock('../api/catalogApi', () => ({
  listCategories: vi.fn(),
  listCrops: vi.fn(),
  listPublicListings: vi.fn(),
  getPublicListing: vi.fn(),
  listFarmListings: vi.fn(),
  getFarmListing: vi.fn(),
  createFarmListing: vi.fn(),
  updateFarmListing: vi.fn(),
  deleteFarmListing: vi.fn(),
  uploadListingPhoto: vi.fn(),
  reorderListingPhotos: vi.fn(),
  deleteListingPhoto: vi.fn(),
}))

vi.mock('../../workspaces/api/workspaceApi', () => ({
  getMyWorkspacesSummary: vi.fn(),
  getFarmManage: vi.fn(),
}))

vi.mock('../../auth/api/authApi', () => ({
  bootstrapSession: vi.fn(),
  logout: vi.fn(),
}))

const sampleCategories: Category[] = [
  {
    id: 'cat-veg',
    slug: 'vegetables',
    name_en: 'Vegetables',
    name_ne: 'तरकारी',
    display_name: 'Vegetables / तरकारी',
    icon_name: 'carrot',
    sort_order: 0,
    crops: [
      {
        id: 'crop-tomato',
        slug: 'tomato',
        name_en: 'Tomato',
        name_ne: 'गोलभेडा',
        display_name: 'Tomato / गोलभेडा',
        default_unit: 'kg',
        default_unit_display: 'kg',
        is_other: false,
      },
    ],
  },
]

const samplePublicDetail: PublicListingDetail = {
  id: 'lst-1',
  display_title: 'Srijana Local Tomato — Tomato / गोलभेडा',
  variety_title: 'Srijana Local Tomato',
  description: 'Fresh morning harvest from Hemja tunnel.',
  packaging_note: '20 kg plastic crates',
  crop: {
    ...sampleCategories[0].crops[0],
    category_id: 'cat-veg',
    category_slug: 'vegetables',
    category_name_en: 'Vegetables',
    category_name_ne: 'तरकारी',
  },
  unit: 'kg',
  unit_display: 'kg',
  price_per_unit: '85.00',
  is_negotiable: true,
  available_quantity: '120.00',
  min_order_quantity: '5.00',
  harvest_date: '2026-12-30',
  quality_grade: 'grade_a',
  quality_grade_display: 'Grade A / Premium',
  is_organic: true,
  status: 'active',
  status_display: 'Active',
  published_at: '2026-12-30T08:00:00Z',
  distance_km: 7.8,
  primary_photo_url: null,
  photo_count: 0,
  photos: [],
  farm: {
    id: 'farm-1',
    name: 'Hemja Fresh Organics',
    slug: 'hemja-fresh-organics',
    province: 'gandaki',
    province_display: 'Gandaki Province',
    district: 'Kaski',
    municipality: 'Pokhara Metropolitan City',
    ward: 25,
    landmark: 'Near Hemja Chowk',
    latitude: 28.27,
    longitude: 83.94,
    is_approximate_location: true,
    show_exact_location: false,
    logo_url: null,
    verification_status: 'verified',
    is_verified: true,
    contact_phone: '+9779846000000',
  },
  created_at: '2026-12-30T08:00:00Z',
  updated_at: '2026-12-30T08:00:00Z',
}

const sampleManageListing: ManageListing = {
  id: 'lst-1',
  farm_id: 'farm-1',
  farm_slug: 'hemja-fresh-organics',
  farm_name: 'Hemja Fresh Organics',
  display_title: 'Srijana Local Tomato — Tomato / गोलभेडा',
  variety_title: 'Srijana Local Tomato',
  description: 'Fresh morning harvest',
  crop: samplePublicDetail.crop,
  unit: 'kg',
  unit_display: 'kg',
  price_per_unit: '85.00',
  is_negotiable: true,
  available_quantity: '120.00',
  min_order_quantity: '5.00',
  harvest_date: '2026-12-30',
  quality_grade: 'grade_a',
  quality_grade_display: 'Grade A / Premium',
  is_organic: true,
  packaging_note: '',
  status: 'active',
  status_display: 'Active',
  published_at: '2026-12-30T08:00:00Z',
  primary_photo_url: null,
  photos: [],
  created_at: '2026-12-30T08:00:00Z',
  updated_at: '2026-12-30T08:00:00Z',
}

function renderWithProviders(
  ui: React.ReactElement,
  initialEntries = ['/'],
  authenticated = false,
) {
  const client = createQueryClient()
  client.setQueryData(['auth', 'session'], {
    isAuthenticated: authenticated,
    user: authenticated
      ? {
          id: 'u1',
          display: 'Aarav Gurung',
          email: 'aarav@example.com',
          first_name: 'Aarav',
          last_name: 'Gurung',
          account_status: 'active',
          is_email_verified: true,
          has_usable_password: true,
        }
      : null,
    flows: [],
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Produce Catalog & Marketplace flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(catalogApi.listCategories).mockResolvedValue(sampleCategories)
    vi.mocked(workspaceApi.getMyWorkspacesSummary).mockResolvedValue({
      farms: [],
      businesses: [],
      individual_buyer: null,
      pending_invitations: [],
      can_create_farm: true,
      can_create_business: true,
    })
  })

  it('redirects guests at / to /marketplace', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/marketplace" element={<div>Public marketplace home</div>} />
      </Routes>,
      ['/'],
      false,
    )
    expect(await screen.findByText('Public marketplace home')).toBeInTheDocument()
  })

  it('renders Marketplace with bilingual cards and category filter', async () => {
    const user = userEvent.setup()
    vi.mocked(catalogApi.listPublicListings).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [samplePublicDetail],
    })

    renderWithProviders(<MarketplacePage />, ['/marketplace'], false)

    expect(await screen.findByText('Srijana Local Tomato')).toBeInTheDocument()
    expect(screen.getByText('Tomato / गोलभेडा')).toBeInTheDocument()
    expect(screen.getAllByText('Organic').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('7.8 km')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Vegetables' }))
    await waitFor(() => {
      const calls = vi.mocked(catalogApi.listPublicListings).mock.calls
      const lastCall = calls[calls.length - 1]?.[0]
      expect(lastCall?.category).toBe('vegetables')
    })
  })

  it('renders ListingDetailPage with farm link and disabled Phase 4/5 preview buttons', async () => {
    vi.mocked(catalogApi.getPublicListing).mockResolvedValueOnce(samplePublicDetail)

    renderWithProviders(
      <Routes>
        <Route path="/marketplace/:id" element={<ListingDetailPage />} />
      </Routes>,
      ['/marketplace/lst-1'],
      false,
    )

    expect(await screen.findByText('Srijana Local Tomato')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view farm storefront/i })).toHaveAttribute(
      'href',
      '/farms/hemja-fresh-organics',
    )
    expect(screen.getByRole('button', { name: /order & negotiate/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /message farmer/i })).toBeDisabled()
  })

  it('validates discrete-unit fractional quantity and MOQ > stock on create form', async () => {
    const user = userEvent.setup()
    vi.mocked(workspaceApi.getFarmManage).mockResolvedValue({
      id: 'farm-1',
      name: 'Hemja Fresh Organics',
      slug: 'hemja-fresh-organics',
      description: '',
      contact_phone: '',
      province: 'gandaki',
      province_display: 'Gandaki Province',
      district: 'Kaski',
      municipality: 'Pokhara Metropolitan City',
      ward: 25,
      landmark: '',
      latitude: 28.27,
      longitude: 83.94,
      show_exact_location: true,
      farm_size_label: '',
      primary_focus: '',
      logo_url: null,
      cover_url: null,
      verification_status: 'verified',
      is_verified: true,
      verified_at: null,
      verification_rejection_reason: '',
      is_active: true,
      my_role: 'owner',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    })
    vi.mocked(catalogApi.createFarmListing).mockResolvedValueOnce(sampleManageListing)

    renderWithProviders(
      <Routes>
        <Route path="/workspaces/farms/:id/listings/new" element={<CreateFarmListingPage />} />
        <Route
          path="/workspaces/farms/:id/listings/:listingId"
          element={<div>Edit listing page</div>}
        />
      </Routes>,
      ['/workspaces/farms/farm-1/listings/new'],
      true,
    )

    expect(await screen.findByLabelText(/crop \/ produce item/i)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/crop \/ produce item/i), 'crop-tomato')
    await user.type(screen.getByLabelText(/price per unit/i), '90')
    await user.selectOptions(screen.getByLabelText(/selling unit/i), 'crate')
    await user.clear(screen.getByLabelText(/available quantity/i))
    await user.type(screen.getByLabelText(/available quantity/i), '2.5')
    await user.clear(screen.getByLabelText(/minimum order qty/i))
    await user.type(screen.getByLabelText(/minimum order qty/i), '5')
    await user.click(screen.getByRole('button', { name: /save listing/i }))

    expect(await screen.findByText(/whole number when selling by crate/i)).toBeInTheDocument()
    expect(catalogApi.createFarmListing).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(/available quantity/i))
    await user.type(screen.getByLabelText(/available quantity/i), '10')
    await user.clear(screen.getByLabelText(/minimum order qty/i))
    await user.type(screen.getByLabelText(/minimum order qty/i), '2')
    await user.click(screen.getByRole('button', { name: /save listing/i }))

    await waitFor(() => {
      expect(catalogApi.createFarmListing).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByText('Edit listing page')).toBeInTheDocument()
  })

  it('keeps FarmListingsSection read-only for member role', async () => {
    vi.mocked(catalogApi.listFarmListings).mockResolvedValueOnce([sampleManageListing])

    renderWithProviders(<FarmListingsSection farmId="farm-1" myRole="member" />, ['/'], true)

    expect(await screen.findByText('Srijana Local Tomato')).toBeInTheDocument()
    expect(screen.getByText(/read-only for member role/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add produce listing/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument()
  })
})
