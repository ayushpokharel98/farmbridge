import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Leaf,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  ShoppingCart,
  Sprout,
} from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { LocationPicker } from '../../../components/shared/map/LocationPicker'
import { Badge, Card } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { VerificationBadge } from '../../workspaces/components/VerificationBadge'
import {
  formatHarvestFreshness,
  formatNpr,
  formatQty,
} from '../constants/catalogConstants'
import { usePublicListing } from '../hooks/useCatalog'
import { ListingPhotoGallery } from '../components/ListingPhotoGallery'

export function ListingDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const listingQuery = usePublicListing(id)

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/marketplace"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to marketplace
        </Link>

        {listingQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : listingQuery.isError || !listingQuery.data ? (
          <Alert variant="error">
            {normalizeApiError(listingQuery.error).message || 'Produce listing not found.'}
          </Alert>
        ) : (
          (() => {
            const listing = listingQuery.data
            const isSoldOut = listing.status === 'sold_out'

            return (
              <div className="space-y-6">
                {isSoldOut && (
                  <Alert variant="warning">
                    This ready-stock listing is currently sold out. Check the farm storefront for
                    other available produce.
                  </Alert>
                )}

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    <ListingPhotoGallery
                      photos={listing.photos}
                      title={listing.display_title}
                      categoryLabel={`${listing.crop.category_name_en} / ${listing.crop.category_name_ne}`}
                    />

                    <Card className="p-6 space-y-4">
                      <h2 className="text-base font-semibold text-foreground">Produce details</h2>
                      {listing.description ? (
                        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                          {listing.description}
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No additional notes provided by the farmer.
                        </p>
                      )}

                      <dl className="grid grid-cols-1 gap-3 border-t border-divider pt-4 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">Category</dt>
                          <dd className="font-medium text-foreground">
                            {listing.crop.category_name_en} / {listing.crop.category_name_ne}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Crop</dt>
                          <dd className="font-medium text-foreground">
                            {listing.crop.display_name}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Harvest date</dt>
                          <dd className="font-medium text-foreground">
                            {listing.harvest_date} ({formatHarvestFreshness(listing.harvest_date)})
                          </dd>
                        </div>
                        {listing.quality_grade_display && (
                          <div>
                            <dt className="text-xs text-muted-foreground">Quality grade</dt>
                            <dd className="font-medium text-foreground">
                              {listing.quality_grade_display}
                            </dd>
                          </div>
                        )}
                        {listing.packaging_note && (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">Packaging / handling</dt>
                            <dd className="font-medium text-foreground">
                              {listing.packaging_note}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </Card>
                  </div>

                  <div className="space-y-5 lg:col-span-5">
                    <Card className="p-6 space-y-5">
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="default">{listing.crop.display_name}</Badge>
                          {listing.is_organic && (
                            <Badge variant="success" className="gap-1">
                              <Leaf className="h-3 w-3" aria-hidden="true" />
                              Organic
                            </Badge>
                          )}
                          {listing.is_negotiable && <Badge variant="warning">Negotiable</Badge>}
                          {isSoldOut && <Badge variant="error">Sold out</Badge>}
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                          {listing.variety_title || listing.crop.name_en}
                        </h1>
                      </div>

                      <div className="rounded-xl bg-surface-secondary/70 p-4 space-y-2">
                        <p className="text-3xl font-bold tracking-tight text-foreground">
                          {formatNpr(listing.price_per_unit)}
                          <span className="text-sm font-normal text-muted-foreground">
                            {' '}
                            / {listing.unit_display}
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            Available:{' '}
                            <strong className="text-foreground">
                              {formatQty(listing.available_quantity)} {listing.unit_display}
                            </strong>
                          </span>
                          <span>
                            MOQ:{' '}
                            <strong className="text-foreground">
                              {formatQty(listing.min_order_quantity)} {listing.unit_display}
                            </strong>
                          </span>
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                          {formatHarvestFreshness(listing.harvest_date)}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        <Button type="button" className="w-full" disabled>
                          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                          Order &amp; Negotiate (Phase 4)
                        </Button>
                        <Button type="button" variant="outline" className="w-full" disabled>
                          <MessageSquare className="h-4 w-4" aria-hidden="true" />
                          Message Farmer (Phase 5)
                        </Button>
                        {listing.farm.contact_phone && (
                          <a
                            href={`tel:${listing.farm.contact_phone}`}
                            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-secondary"
                          >
                            <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                            Call {listing.farm.contact_phone}
                          </a>
                        )}
                      </div>
                    </Card>

                    <Card className="p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card">
                            {listing.farm.logo_url ? (
                              <img
                                src={listing.farm.logo_url}
                                alt={listing.farm.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Sprout className="h-5 w-5 text-primary" aria-hidden="true" />
                            )}
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Sold by</p>
                            <h2 className="text-base font-semibold text-foreground">
                              {listing.farm.name}
                            </h2>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              {listing.farm.municipality}
                              {listing.farm.ward ? `-${listing.farm.ward}` : ''},{' '}
                              {listing.farm.district}
                            </p>
                          </div>
                        </div>
                        <VerificationBadge
                          status={listing.farm.verification_status}
                          kind="farm"
                          compact
                        />
                      </div>

                      <LocationPicker
                        latitude={listing.farm.latitude}
                        longitude={listing.farm.longitude}
                        approximate={listing.farm.is_approximate_location}
                        readOnly
                        heightClass="h-48"
                      />

                      <Link to={`/farms/${listing.farm.slug}`} className="block">
                        <Button variant="secondary" className="w-full" size="sm">
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          View farm storefront
                        </Button>
                      </Link>
                    </Card>
                  </div>
                </div>
              </div>
            )
          })()
        )}
      </div>
    </AppShell>
  )
}
