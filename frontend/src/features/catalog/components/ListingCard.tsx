import { Link } from 'react-router'
import { Calendar, Leaf, MapPin, ShoppingBasket, Sprout } from 'lucide-react'
import { Badge, Card } from '../../../components/ui/Primitives'
import { VerificationBadge } from '../../workspaces/components/VerificationBadge'
import {
  formatHarvestFreshness,
  formatNpr,
  formatQty,
} from '../constants/catalogConstants'
import type { PublicListing } from '../types/catalog.types'

export interface ListingCardProps {
  listing: PublicListing
  hideFarmRow?: boolean
}

export function ListingCard({ listing, hideFarmRow = false }: ListingCardProps) {
  return (
    <Link
      to={`/marketplace/${listing.id}`}
      className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex h-full flex-col overflow-hidden transition-colors group-hover:border-primary/50">
        <div className="relative h-40 overflow-hidden bg-surface-secondary">
          {listing.primary_photo_url ? (
            <img
              src={listing.primary_photo_url}
              alt={listing.display_title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-secondary/60 text-primary">
              <ShoppingBasket className="h-8 w-8 opacity-65" aria-hidden="true" />
              <span className="text-xs font-medium text-secondary-foreground">
                {listing.crop.category_name_en}
              </span>
            </div>
          )}

          <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
            {listing.is_organic && (
              <Badge variant="success" className="gap-1 shadow-xs">
                <Leaf className="h-3 w-3" aria-hidden="true" />
                Organic
              </Badge>
            )}
            {listing.quality_grade === 'grade_a' && (
              <Badge variant="info" className="shadow-xs">
                Grade A
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="space-y-1">
            <p className="truncate text-xs font-medium text-primary">
              {listing.crop.display_name}
            </p>
            <h3 className="line-clamp-1 text-base font-semibold text-foreground group-hover:text-primary">
              {listing.variety_title || listing.crop.name_en}
            </h3>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-lg font-bold tracking-tight text-foreground">
              {formatNpr(listing.price_per_unit)}
              <span className="text-xs font-normal text-muted-foreground">
                {' '}
                / {listing.unit_display}
              </span>
            </p>
            {listing.is_negotiable && <Badge variant="warning">Negotiable</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              <strong className="font-medium text-foreground">
                {formatQty(listing.available_quantity)}
              </strong>{' '}
              {listing.unit_display} avail.
            </span>
            <span>
              MOQ {formatQty(listing.min_order_quantity)} {listing.unit_display}
            </span>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            <span>{formatHarvestFreshness(listing.harvest_date)}</span>
          </p>

          {!hideFarmRow && (
            <div className="mt-auto flex flex-col gap-1.5 border-t border-divider pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
                  <Sprout className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{listing.farm.name}</span>
                </span>
                <VerificationBadge
                  status={listing.farm.verification_status}
                  kind="farm"
                  compact
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex min-w-0 items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {listing.farm.municipality}, {listing.farm.district}
                  </span>
                </span>
                {listing.distance_km !== null ? (
                  <span className="shrink-0 font-medium text-foreground">
                    {listing.distance_km} km
                  </span>
                ) : listing.farm.is_approximate_location ? (
                  <span className="shrink-0">Approx.</span>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </Card>
    </Link>
  )
}
