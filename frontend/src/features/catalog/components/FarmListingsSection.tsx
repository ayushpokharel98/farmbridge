import { useState } from 'react'
import { Link } from 'react-router'
import {
  Archive,
  Edit3,
  Loader2,
  Pause,
  Play,
  Plus,
  ShoppingBasket,
  Trash2,
} from 'lucide-react'
import { Badge } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  LISTING_STATUS_BADGE,
  formatHarvestFreshness,
  formatNpr,
  formatQty,
} from '../constants/catalogConstants'
import {
  useDeleteFarmListing,
  useFarmListings,
  useUpdateFarmListing,
} from '../hooks/useCatalog'
import type { ListingStatus, ManageListing } from '../types/catalog.types'
import type { WorkspaceRole } from '../../workspaces/types/workspace.types'

export interface FarmListingsSectionProps {
  farmId: string
  myRole: WorkspaceRole | null
}

const STATUS_TABS: { value: ListingStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'paused', label: 'Paused' },
  { value: 'sold_out', label: 'Sold out' },
  { value: 'archived', label: 'Archived' },
]

export function FarmListingsSection({ farmId, myRole }: FarmListingsSectionProps) {
  const canEdit = myRole === 'owner' || myRole === 'manager'
  const [statusFilter, setStatusFilter] = useState<ListingStatus | ''>('')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const listingsQuery = useFarmListings(farmId, statusFilter)
  const updateMutation = useUpdateFarmListing(farmId)
  const deleteMutation = useDeleteFarmListing(farmId)

  async function changeStatus(listing: ManageListing, nextStatus: ListingStatus) {
    setFeedback(null)
    try {
      await updateMutation.mutateAsync({ id: listing.id, payload: { status: nextStatus } })
      setFeedback({
        variant: 'success',
        message: `${listing.variety_title || listing.crop.name_en} marked as ${LISTING_STATUS_BADGE[nextStatus].label}.`,
      })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  async function handleDelete(listing: ManageListing) {
    setFeedback(null)
    try {
      await deleteMutation.mutateAsync(listing.id)
      setFeedback({ variant: 'success', message: 'Draft listing deleted.' })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">Ready-stock produce listings</h2>
          <p className="text-xs text-muted-foreground">
            {canEdit
              ? 'Publish harvested produce with NPR pricing, MOQ, and up to 5 photos per listing.'
              : 'Viewing farm listings (read-only for Member role).'}
          </p>
        </div>

        {canEdit && (
          <Link to={`/workspaces/farms/${farmId}/listings/new`}>
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add produce listing
            </Button>
          </Link>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((item) => (
          <button
            key={item.value || 'all'}
            type="button"
            onClick={() => setStatusFilter(item.value)}
            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              statusFilter === item.value
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-secondary text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      {listingsQuery.isLoading ? (
        <div className="flex items-center justify-center p-10">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        </div>
      ) : listingsQuery.isError ? (
        <Alert variant="error">{normalizeApiError(listingsQuery.error).message}</Alert>
      ) : !listingsQuery.data || listingsQuery.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-secondary/50 p-8 text-center">
          <ShoppingBasket className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-foreground">No produce listings yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {canEdit
              ? 'Create your first ready-stock listing so local Pokhara buyers can discover it.'
              : 'Listings published by farm managers will appear here.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {listingsQuery.data.map((listing) => {
            const badge = LISTING_STATUS_BADGE[listing.status]
            return (
              <li
                key={listing.id}
                className="flex flex-col gap-4 rounded-xl border border-border bg-surface-secondary/40 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card">
                  {listing.primary_photo_url ? (
                    <img
                      src={listing.primary_photo_url}
                      alt={listing.display_title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ShoppingBasket className="h-6 w-6 text-primary/70" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {listing.variety_title || listing.crop.name_en}
                    </span>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {listing.is_organic && <Badge variant="success">Organic</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {listing.crop.display_name} · {formatHarvestFreshness(listing.harvest_date)}
                  </p>
                  <p className="text-xs text-foreground">
                    <strong>{formatNpr(listing.price_per_unit)}</strong> / {listing.unit_display}{' '}
                    · Stock: {formatQty(listing.available_quantity)} {listing.unit_display} · MOQ:{' '}
                    {formatQty(listing.min_order_quantity)}
                  </p>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/workspaces/farms/${farmId}/listings/${listing.id}`}>
                      <Button variant="outline" size="sm">
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                    </Link>

                    {listing.status === 'active' && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={updateMutation.isPending}
                        onClick={() => changeStatus(listing, 'paused')}
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </Button>
                    )}

                    {(listing.status === 'draft' || listing.status === 'paused') && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={updateMutation.isPending}
                        onClick={() => changeStatus(listing, 'active')}
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Publish
                      </Button>
                    )}

                    {listing.status === 'draft' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deleteMutation.isPending}
                        aria-label={`Delete draft ${listing.variety_title || listing.crop.name_en}`}
                        onClick={() => handleDelete(listing)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                      </Button>
                    ) : listing.status !== 'archived' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={updateMutation.isPending}
                        aria-label={`Archive ${listing.variety_title || listing.crop.name_en}`}
                        onClick={() => changeStatus(listing, 'archived')}
                      >
                        <Archive className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
