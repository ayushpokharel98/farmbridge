import { apiRequest } from '../../../lib/http/client'
import type { PaginatedResponse } from '../../workspaces/types/workspace.types'
import type {
  Category,
  Crop,
  ListingPhoto,
  ListingStatus,
  ManageListing,
  ProduceUnit,
  PublicListing,
  PublicListingDetail,
  QualityGrade,
} from '../types/catalog.types'

const BASE = '/catalog'

export interface PublicListingsQueryParams {
  q?: string
  category?: string
  crop?: string
  farm?: string
  province?: string
  district?: string
  unit?: ProduceUnit | ''
  quality_grade?: QualityGrade
  min_price?: string
  max_price?: string
  is_negotiable?: boolean
  is_organic?: boolean
  verified?: boolean
  harvested_within_days?: number
  lat?: number | null
  lng?: number | null
  radius_km?: number | null
  ordering?: 'newest' | 'distance' | 'price_asc' | 'price_desc' | 'freshest' | 'stock_desc'
  page?: number
}

export async function listCategories(): Promise<Category[]> {
  return apiRequest<Category[]>({
    method: 'GET',
    url: `${BASE}/categories/`,
    _skipAuthRefresh: true,
  })
}

export async function listCrops(params?: { q?: string; category?: string }): Promise<Crop[]> {
  return apiRequest<Crop[]>({
    method: 'GET',
    url: `${BASE}/crops/`,
    params,
    _skipAuthRefresh: true,
  })
}

export async function listPublicListings(
  params: PublicListingsQueryParams = {},
): Promise<PaginatedResponse<PublicListing>> {
  const query: Record<string, string | number | boolean> = {}
  if (params.q) query.q = params.q
  if (params.category) query.category = params.category
  if (params.crop) query.crop = params.crop
  if (params.farm) query.farm = params.farm
  if (params.province) query.province = params.province
  if (params.district) query.district = params.district
  if (params.unit) query.unit = params.unit
  if (params.quality_grade) query.quality_grade = params.quality_grade
  if (params.min_price) query.min_price = params.min_price
  if (params.max_price) query.max_price = params.max_price
  if (params.is_negotiable) query.is_negotiable = true
  if (params.is_organic) query.is_organic = true
  if (params.verified) query.verified = true
  if (params.harvested_within_days) query.harvested_within_days = params.harvested_within_days
  if (params.lat !== undefined && params.lat !== null) query.lat = params.lat
  if (params.lng !== undefined && params.lng !== null) query.lng = params.lng
  if (params.radius_km !== undefined && params.radius_km !== null) {
    query.radius_km = params.radius_km
  }
  if (params.ordering) query.ordering = params.ordering
  if (params.page && params.page > 1) query.page = params.page

  return apiRequest<PaginatedResponse<PublicListing>>({
    method: 'GET',
    url: `${BASE}/listings/`,
    params: query,
    _skipAuthRefresh: true,
  })
}

export async function getPublicListing(
  listingId: string,
  coords?: { lat?: number | null; lng?: number | null },
): Promise<PublicListingDetail> {
  const params: Record<string, number> = {}
  if (coords?.lat !== undefined && coords?.lat !== null) params.lat = coords.lat
  if (coords?.lng !== undefined && coords?.lng !== null) params.lng = coords.lng

  return apiRequest<PublicListingDetail>({
    method: 'GET',
    url: `${BASE}/listings/${listingId}/`,
    params,
    _skipAuthRefresh: true,
  })
}

export async function listFarmListings(
  farmId: string,
  statusFilter?: ListingStatus | '',
): Promise<ManageListing[]> {
  return apiRequest<ManageListing[]>({
    method: 'GET',
    url: `${BASE}/farms/${farmId}/listings/`,
    params: statusFilter ? { status: statusFilter } : undefined,
  })
}

export async function getFarmListing(
  farmId: string,
  listingId: string,
): Promise<ManageListing> {
  return apiRequest<ManageListing>({
    method: 'GET',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/`,
  })
}

export async function createFarmListing(
  farmId: string,
  payload: Record<string, unknown>,
): Promise<ManageListing> {
  return apiRequest<ManageListing>({
    method: 'POST',
    url: `${BASE}/farms/${farmId}/listings/`,
    data: payload,
  })
}

export async function updateFarmListing(
  farmId: string,
  listingId: string,
  payload: Record<string, unknown>,
): Promise<ManageListing> {
  return apiRequest<ManageListing>({
    method: 'PATCH',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/`,
    data: payload,
  })
}

export async function deleteFarmListing(farmId: string, listingId: string): Promise<void> {
  await apiRequest({
    method: 'DELETE',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/`,
  })
}

export async function uploadListingPhoto(
  farmId: string,
  listingId: string,
  payload: { file: File; caption?: string; is_primary?: boolean },
): Promise<ListingPhoto> {
  const formData = new FormData()
  formData.append('file', payload.file)
  if (payload.caption) formData.append('caption', payload.caption)
  if (payload.is_primary) formData.append('is_primary', 'true')
  return apiRequest<ListingPhoto>({
    method: 'POST',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/photos/`,
    data: formData,
    headers: { 'Content-Type': undefined },
  })
}

export async function reorderListingPhotos(
  farmId: string,
  listingId: string,
  payload: { ordered_ids?: string[]; primary_photo_id?: string },
): Promise<ListingPhoto[]> {
  return apiRequest<ListingPhoto[]>({
    method: 'PATCH',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/photos/reorder/`,
    data: payload,
  })
}

export async function deleteListingPhoto(
  farmId: string,
  listingId: string,
  photoId: string,
): Promise<void> {
  await apiRequest({
    method: 'DELETE',
    url: `${BASE}/farms/${farmId}/listings/${listingId}/photos/${photoId}/`,
  })
}
