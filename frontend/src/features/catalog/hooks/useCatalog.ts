import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createFarmListing,
  deleteFarmListing,
  deleteListingPhoto,
  getFarmListing,
  getPublicListing,
  listCategories,
  listCrops,
  listFarmListings,
  listPublicListings,
  reorderListingPhotos,
  updateFarmListing,
  uploadListingPhoto,
  type PublicListingsQueryParams,
} from '../api/catalogApi'
import type { ListingStatus } from '../types/catalog.types'

export const catalogKeys = {
  categories: ['catalog', 'categories'] as const,
  crops: (params?: { q?: string; category?: string }) => ['catalog', 'crops', params ?? {}] as const,
  publicListings: (params: PublicListingsQueryParams) =>
    ['catalog', 'public-listings', params] as const,
  publicListing: (id: string, coords?: { lat?: number | null; lng?: number | null }) =>
    ['catalog', 'public-listing', id, coords ?? {}] as const,
  farmListings: (farmId: string, status?: ListingStatus | '') =>
    ['catalog', 'farm-listings', farmId, status ?? ''] as const,
  farmListing: (farmId: string, listingId: string) =>
    ['catalog', 'farm-listing', farmId, listingId] as const,
}

export function useCategories() {
  return useQuery({
    queryKey: catalogKeys.categories,
    queryFn: listCategories,
    staleTime: 5 * 60 * 1000,
  })
}

export function useCrops(params?: { q?: string; category?: string }) {
  return useQuery({
    queryKey: catalogKeys.crops(params),
    queryFn: () => listCrops(params),
    staleTime: 5 * 60 * 1000,
  })
}

export function usePublicListings(params: PublicListingsQueryParams) {
  return useQuery({
    queryKey: catalogKeys.publicListings(params),
    queryFn: () => listPublicListings(params),
  })
}

export function usePublicListing(
  listingId: string,
  coords?: { lat?: number | null; lng?: number | null },
) {
  return useQuery({
    queryKey: catalogKeys.publicListing(listingId, coords),
    queryFn: () => getPublicListing(listingId, coords),
    enabled: Boolean(listingId),
  })
}

export function useFarmListings(farmId: string, status?: ListingStatus | '') {
  return useQuery({
    queryKey: catalogKeys.farmListings(farmId, status),
    queryFn: () => listFarmListings(farmId, status),
    enabled: Boolean(farmId),
  })
}

export function useFarmListing(farmId: string, listingId: string) {
  return useQuery({
    queryKey: catalogKeys.farmListing(farmId, listingId),
    queryFn: () => getFarmListing(farmId, listingId),
    enabled: Boolean(farmId && listingId),
  })
}

function invalidateCatalogListings(qc: ReturnType<typeof useQueryClient>, farmId: string) {
  void qc.invalidateQueries({ queryKey: ['catalog', 'farm-listings', farmId] })
  void qc.invalidateQueries({ queryKey: ['catalog', 'public-listings'] })
  void qc.invalidateQueries({ queryKey: ['catalog', 'public-listing'] })
}

export function useCreateFarmListing(farmId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => createFarmListing(farmId, payload),
    onSuccess: (listing) => {
      qc.setQueryData(catalogKeys.farmListing(farmId, listing.id), listing)
      invalidateCatalogListings(qc, farmId)
    },
  })
}

export function useUpdateFarmListing(farmId: string, listingId?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateFarmListing(farmId, id, payload),
    onSuccess: (listing) => {
      qc.setQueryData(catalogKeys.farmListing(farmId, listing.id), listing)
      if (listingId) {
        qc.setQueryData(catalogKeys.farmListing(farmId, listingId), listing)
      }
      invalidateCatalogListings(qc, farmId)
    },
  })
}

export function useDeleteFarmListing(farmId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (listingId: string) => deleteFarmListing(farmId, listingId),
    onSuccess: (_, listingId) => {
      qc.removeQueries({ queryKey: catalogKeys.farmListing(farmId, listingId) })
      invalidateCatalogListings(qc, farmId)
    },
  })
}

export function useUploadListingPhoto(farmId: string, listingId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: { file: File; caption?: string; is_primary?: boolean }) =>
      uploadListingPhoto(farmId, listingId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: catalogKeys.farmListing(farmId, listingId) })
      invalidateCatalogListings(qc, farmId)
    },
  })
}

export function useReorderListingPhotos(farmId: string, listingId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: { ordered_ids?: string[]; primary_photo_id?: string }) =>
      reorderListingPhotos(farmId, listingId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: catalogKeys.farmListing(farmId, listingId) })
      invalidateCatalogListings(qc, farmId)
    },
  })
}

export function useDeleteListingPhoto(farmId: string, listingId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (photoId: string) => deleteListingPhoto(farmId, listingId, photoId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: catalogKeys.farmListing(farmId, listingId) })
      invalidateCatalogListings(qc, farmId)
    },
  })
}
