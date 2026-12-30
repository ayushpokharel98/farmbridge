import { useState } from 'react'
import { Link } from 'react-router'
import { List, Map as MapIcon, MapPin, Search, Sprout } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { FarmsMap } from '../../../components/shared/map/FarmsMap'
import { POKHARA_CENTER } from '../../../components/shared/map/constants'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Primitives'
import { Alert } from '../../../components/ui/Alert'
import { NEPAL_PROVINCES } from '../../profile/constants/nepalLocations'
import { normalizeApiError } from '../../../lib/http/errors'
import { usePublicFarms } from '../hooks/useWorkspaces'
import { VerificationBadge } from '../components/VerificationBadge'

export function FarmsDirectoryPage() {
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [province, setProvince] = useState('')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [radiusKm, setRadiusKm] = useState<string>('')
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list')

  const parsedRadius = radiusKm ? Number(radiusKm) : null
  const farmsQuery = usePublicFarms({
    q: query,
    province,
    verified: verifiedOnly,
    lat: parsedRadius ? POKHARA_CENTER.lat : null,
    lng: parsedRadius ? POKHARA_CENTER.lng : null,
    radius_km: parsedRadius,
    ordering: parsedRadius ? 'distance' : 'newest',
  })

  const farms = farmsQuery.data?.results ?? []

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Pokhara &middot; Gandaki Province
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Local Farms Directory
            </h1>
            <p className="text-sm text-muted-foreground">
              Discover producers directly across Nepal. Filter by location, distance, or
              verified badge.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-secondary p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                viewMode === 'map'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              Map
            </button>
          </div>
        </div>

        {/* Filters */}
        <Card className="p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setQuery(searchInput.trim())
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center"
          >
            <div className="relative sm:col-span-4">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search farm, crop focus, district…"
                aria-label="Search farms"
                className="h-10 w-full rounded-lg border border-input-border bg-input-bg pl-9 pr-3 text-sm text-foreground placeholder:text-input-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <select
              aria-label="Filter by province"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="h-10 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-foreground sm:col-span-3"
            >
              <option value="">All provinces</option>
              {NEPAL_PROVINCES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Distance from Pokhara"
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className="h-10 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-foreground sm:col-span-2"
            >
              <option value="">Any distance</option>
              <option value="10">Within 10 km</option>
              <option value="25">Within 25 km</option>
              <option value="50">Within 50 km</option>
              <option value="100">Within 100 km</option>
            </select>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground sm:col-span-2">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="h-4 w-4 rounded border-input-border accent-primary"
              />
              <span>Verified only</span>
            </label>

            <Button type="submit" size="md" className="sm:col-span-1">
              Go
            </Button>
          </form>
        </Card>

        {farmsQuery.isError && (
          <Alert variant="error">{normalizeApiError(farmsQuery.error).message}</Alert>
        )}

        {farmsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="h-56 animate-pulse bg-surface-secondary" >
                <div className="sr-only">Loading farm</div>
              </Card>
            ))}
          </div>
        ) : farms.length === 0 ? (
          <Card className="p-10 text-center">
            <Sprout className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-foreground">No farms found</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try clearing your filters or expanding the search radius around Pokhara.
            </p>
          </Card>
        ) : viewMode === 'map' ? (
          <FarmsMap farms={farms} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {farms.map((farm) => (
              <Link
                key={farm.id}
                to={`/farms/${farm.slug}`}
                className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="flex h-full flex-col overflow-hidden transition-colors group-hover:border-primary/50">
                  <div className="relative h-28 bg-surface-secondary">
                    {farm.cover_url ? (
                      <img
                        src={farm.cover_url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-secondary/60 text-primary">
                        <Sprout className="h-8 w-8 opacity-60" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card">
                        {farm.logo_url ? (
                          <img
                            src={farm.logo_url}
                            alt={farm.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Sprout className="h-5 w-5 text-primary" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-base font-semibold text-foreground group-hover:text-primary">
                          {farm.name}
                        </h2>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {farm.municipality}, {farm.district}
                          </span>
                        </p>
                      </div>
                    </div>

                    {farm.primary_focus && (
                      <p className="line-clamp-1 text-xs font-medium text-accent-subtle-foreground">
                        {farm.primary_focus}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-divider">
                      <VerificationBadge status={farm.verification_status} kind="farm" compact />
                      <span className="text-xs text-muted-foreground">
                        {farm.distance_km !== null
                          ? `${farm.distance_km} km away`
                          : farm.is_approximate_location
                            ? 'Approx. area'
                            : farm.province_display}
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
