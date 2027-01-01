import { Link, useParams } from 'react-router'
import { ArrowLeft, Loader2, MapPin, Phone, Sprout } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { LocationPicker } from '../../../components/shared/map/LocationPicker'
import { Card } from '../../../components/ui/Primitives'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { usePublicFarm } from '../hooks/useWorkspaces'
import { VerificationBadge } from '../components/VerificationBadge'
import { usePublicListings } from '../../catalog/hooks/useCatalog'
import { ListingCard } from '../../catalog/components/ListingCard'

export function FarmStorefrontPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const farmQuery = usePublicFarm(slug)
  const listingsQuery = usePublicListings({ farm: slug })

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/farms"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to farms
        </Link>

        {farmQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : farmQuery.isError || !farmQuery.data ? (
          <Alert variant="error">
            {normalizeApiError(farmQuery.error).message || 'Farm not found.'}
          </Alert>
        ) : (
          <>
            <Card className="overflow-hidden">
              <div className="h-44 bg-surface-secondary sm:h-56">
                {farmQuery.data.cover_url ? (
                  <img
                    src={farmQuery.data.cover_url}
                    alt={`${farmQuery.data.name} cover`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-secondary/50 text-primary">
                    <Sprout className="h-12 w-12 opacity-50" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="p-6 space-y-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-card">
                      {farmQuery.data.logo_url ? (
                        <img
                          src={farmQuery.data.logo_url}
                          alt={farmQuery.data.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Sprout className="h-7 w-7 text-primary" aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {farmQuery.data.name}
                      </h1>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                          {farmQuery.data.municipality}
                          {farmQuery.data.ward ? `-${farmQuery.data.ward}` : ''},{' '}
                          {farmQuery.data.district}, {farmQuery.data.province_display}
                        </span>
                        {farmQuery.data.contact_phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
                            {farmQuery.data.contact_phone}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <VerificationBadge status={farmQuery.data.verification_status} kind="farm" />
                </div>

                {farmQuery.data.description && (
                  <p className="text-sm leading-relaxed text-foreground">
                    {farmQuery.data.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {farmQuery.data.primary_focus && (
                    <span className="rounded-full bg-accent-subtle px-3 py-1 font-medium text-accent-subtle-foreground">
                      Focus: {farmQuery.data.primary_focus}
                    </span>
                  )}
                  {farmQuery.data.farm_size_label && (
                    <span className="rounded-full bg-surface-secondary px-3 py-1 font-medium text-foreground">
                      Size: {farmQuery.data.farm_size_label}
                    </span>
                  )}
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="p-6 lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-foreground">Ready-stock produce</h2>
                  <Link
                    to="/marketplace"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Browse marketplace
                  </Link>
                </div>

                {listingsQuery.isLoading ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
                  </div>
                ) : listingsQuery.data && listingsQuery.data.results.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {listingsQuery.data.results.map((listing) => (
                      <ListingCard key={listing.id} listing={listing} hideFarmRow />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-surface-secondary/60 p-8 text-center">
                    <Sprout className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-foreground">
                      No active produce listings right now
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Check back soon when {farmQuery.data.name} harvests fresh stock.
                    </p>
                  </div>
                )}
              </Card>

              <Card className="p-6 lg:col-span-5 space-y-3">
                <h2 className="text-base font-semibold text-foreground">Location</h2>
                <LocationPicker
                  latitude={farmQuery.data.latitude}
                  longitude={farmQuery.data.longitude}
                  approximate={farmQuery.data.is_approximate_location}
                  readOnly
                  heightClass="h-56"
                />
                {farmQuery.data.landmark && (
                  <p className="text-xs text-muted-foreground">
                    Landmark: {farmQuery.data.landmark}
                  </p>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  )
}
