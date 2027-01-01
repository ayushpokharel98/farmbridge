import { useState } from 'react'
import { List, Map as MapIcon, Navigation, Search, ShoppingBasket } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { POKHARA_CENTER } from '../../../components/shared/map/constants'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Primitives'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { useSession } from '../../auth/hooks/useAuth'
import { useMyWorkspaces } from '../../workspaces/hooks/useWorkspaces'
import { useCategories, usePublicListings } from '../hooks/useCatalog'
import { ListingCard } from '../components/ListingCard'
import { ListingsMap } from '../components/ListingsMap'
import type { PublicListingsQueryParams } from '../api/catalogApi'

export function MarketplacePage() {
  const { data: session } = useSession()
  const isAuthenticated = Boolean(session?.isAuthenticated)
  const myWorkspaces = useMyWorkspaces()

  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [crop, setCrop] = useState('')
  const [radiusKm, setRadiusKm] = useState<string>('')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [organicOnly, setOrganicOnly] = useState(false)
  const [negotiableOnly, setNegotiableOnly] = useState(false)
  const [ordering, setOrdering] = useState<NonNullable<PublicListingsQueryParams['ordering']>>(
    'newest',
  )
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list')
  const [geoOrigin, setGeoOrigin] = useState<{ lat: number; lng: number } | null>(null)
  const [geoNote, setGeoNote] = useState<string | null>(null)

  const categoriesQuery = useCategories()
  const categories = categoriesQuery.data ?? []
  const selectedCategory = categories.find((c) => c.slug === category)

  const savedBuyerOrigin =
    isAuthenticated && myWorkspaces.data?.individual_buyer?.latitude !== null &&
    myWorkspaces.data?.individual_buyer?.latitude !== undefined &&
    myWorkspaces.data?.individual_buyer?.longitude !== null &&
    myWorkspaces.data?.individual_buyer?.longitude !== undefined
      ? {
          lat: myWorkspaces.data.individual_buyer.latitude,
          lng: myWorkspaces.data.individual_buyer.longitude,
        }
      : isAuthenticated && myWorkspaces.data?.businesses?.[0]?.latitude !== null &&
        myWorkspaces.data?.businesses?.[0]?.latitude !== undefined &&
        myWorkspaces.data?.businesses?.[0]?.longitude !== null &&
        myWorkspaces.data?.businesses?.[0]?.longitude !== undefined
        ? {
            lat: myWorkspaces.data.businesses[0].latitude,
            lng: myWorkspaces.data.businesses[0].longitude,
          }
        : null

  const activeOrigin = geoOrigin ?? savedBuyerOrigin ?? POKHARA_CENTER
  const parsedRadius = radiusKm ? Number(radiusKm) : null
  const needsCoords = Boolean(parsedRadius || ordering === 'distance')

  const listingsQuery = usePublicListings({
    q: query,
    category,
    crop,
    verified: verifiedOnly || undefined,
    is_organic: organicOnly || undefined,
    is_negotiable: negotiableOnly || undefined,
    lat: needsCoords ? activeOrigin.lat : null,
    lng: needsCoords ? activeOrigin.lng : null,
    radius_km: parsedRadius,
    ordering: parsedRadius && ordering === 'newest' ? 'distance' : ordering,
  })

  const listings = listingsQuery.data?.results ?? []

  function useCurrentLocation() {
    setGeoNote(null)
    if (!navigator.geolocation) {
      setGeoNote('Geolocation is not supported in this browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setGeoNote('Using your current location for distance filters.')
      },
      () => {
        setGeoNote('Unable to access location. Using Pokhara center instead.')
      },
    )
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Pokhara &middot; Ready-Stock Marketplace
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Fresh Local Produce
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse harvested crops directly from farms across Gandaki Province and Nepal.
              Search in English or Nepali.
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

        {/* Category chips */}
        {categories.length > 0 && (
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter by produce category"
          >
            <button
              type="button"
              onClick={() => {
                setCategory('')
                setCrop('')
              }}
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                category === ''
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-foreground hover:bg-surface-secondary'
              }`}
            >
              All produce
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.slug)
                  setCrop('')
                }}
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  category === cat.slug
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-card text-foreground hover:bg-surface-secondary'
                }`}
              >
                {cat.name_en}
              </button>
            ))}
          </div>
        )}

        {/* Filter bar */}
        <Card className="p-4 space-y-3">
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
                placeholder="Search tomato, गोलभेडा, farm…"
                aria-label="Search produce listings"
                className="h-10 w-full rounded-lg border border-input-border bg-input-bg pl-9 pr-3 text-sm text-foreground placeholder:text-input-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <select
              aria-label="Filter by crop"
              value={crop}
              onChange={(e) => setCrop(e.target.value)}
              disabled={!selectedCategory}
              className="h-10 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-foreground disabled:opacity-60 sm:col-span-3"
            >
              <option value="">
                {selectedCategory ? `All ${selectedCategory.name_en}` : 'Select category for crops'}
              </option>
              {selectedCategory?.crops.map((item) => (
                <option key={item.id} value={item.slug}>
                  {item.display_name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by radius"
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

            <select
              aria-label="Sort produce listings"
              value={ordering}
              onChange={(e) =>
                setOrdering(e.target.value as NonNullable<PublicListingsQueryParams['ordering']>)
              }
              className="h-10 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-foreground sm:col-span-2"
            >
              <option value="newest">Newest</option>
              <option value="distance">Nearest first</option>
              <option value="freshest">Freshest harvest</option>
              <option value="price_asc">Lowest price</option>
              <option value="price_desc">Highest price</option>
              <option value="stock_desc">Most stock</option>
            </select>

            <Button type="submit" size="md" className="sm:col-span-1">
              Go
            </Button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3">
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-input-border accent-primary"
                />
                Verified farms
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={organicOnly}
                  onChange={(e) => setOrganicOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-input-border accent-primary"
                />
                Organic
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-foreground">
                <input
                  type="checkbox"
                  checked={negotiableOnly}
                  onChange={(e) => setNegotiableOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-input-border accent-primary"
                />
                Negotiable
              </label>
            </div>

            <Button type="button" variant="ghost" size="sm" onClick={useCurrentLocation}>
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Use my location
            </Button>
          </div>
          {geoNote && <p className="text-xs text-muted-foreground">{geoNote}</p>}
        </Card>

        {listingsQuery.isError && (
          <Alert variant="error">{normalizeApiError(listingsQuery.error).message}</Alert>
        )}

        {listingsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="h-72 animate-pulse bg-surface-secondary">
                <div className="sr-only">Loading listing</div>
              </Card>
            ))}
          </div>
        ) : listings.length === 0 ? (
          <Card className="p-10 text-center">
            <ShoppingBasket className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-foreground">
              No ready-stock produce found
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Try clearing your filters or searching in English or Nepali.
            </p>
          </Card>
        ) : viewMode === 'map' ? (
          <ListingsMap listings={listings} center={activeOrigin} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
