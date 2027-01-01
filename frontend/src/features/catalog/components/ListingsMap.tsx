import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { useNavigate } from 'react-router'
import { POKHARA_CENTER } from '../../../components/shared/map/constants'
import { formatNpr } from '../constants/catalogConstants'
import type { PublicListing } from '../types/catalog.types'

export interface ListingsMapProps {
  listings: PublicListing[]
  center?: { lat: number; lng: number }
  heightClass?: string
}

export function ListingsMap({
  listings,
  center = POKHARA_CENTER,
  heightClass = 'h-[460px]',
}: ListingsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom: 12,
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()
    const grouped = new Map<string, PublicListing[]>()
    for (const listing of listings) {
      if (listing.farm.latitude === null || listing.farm.longitude === null) continue
      const existing = grouped.get(listing.farm.id) ?? []
      existing.push(listing)
      grouped.set(listing.farm.id, existing)
    }

    const bounds: L.LatLngExpression[] = []

    for (const farmListings of grouped.values()) {
      const farm = farmListings[0].farm
      const pos: L.LatLngExpression = [farm.latitude as number, farm.longitude as number]
      bounds.push(pos)

      const color = farm.is_verified ? '#234F3A' : farm.is_approximate_location ? '#9A5415' : '#255D7E'
      const icon = L.divIcon({
        className: 'farmbridge-listing-pin',
        html: `<div style="min-width:24px;height:24px;padding:0 6px;border-radius:9999px;background:${color};color:#FFFFFF;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${farmListings.length}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      })

      const popup = document.createElement('div')
      popup.style.minWidth = '210px'
      const heading = document.createElement('strong')
      heading.textContent = farm.name
      const meta = document.createElement('div')
      meta.style.fontSize = '11px'
      meta.style.color = '#57605A'
      meta.style.marginTop = '2px'
      meta.textContent = [
        `${farm.municipality}, ${farm.district}`,
        farm.is_approximate_location ? 'Approx. area' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      popup.append(heading, meta)

      const listEl = document.createElement('div')
      listEl.style.marginTop = '8px'
      listEl.style.display = 'flex'
      listEl.style.flexDirection = 'column'
      listEl.style.gap = '4px'

      for (const item of farmListings.slice(0, 4)) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = `${item.variety_title || item.crop.name_en} — ${formatNpr(item.price_per_unit)}/${item.unit_display}`
        btn.style.textAlign = 'left'
        btn.style.padding = '4px 6px'
        btn.style.borderRadius = '6px'
        btn.style.border = '1px solid #D8D3C8'
        btn.style.background = '#F7F6F2'
        btn.style.color = '#1C211E'
        btn.style.cursor = 'pointer'
        btn.style.fontSize = '11px'
        btn.addEventListener('click', () => navigate(`/marketplace/${item.id}`))
        listEl.append(btn)
      }
      if (farmListings.length > 4) {
        const more = document.createElement('div')
        more.style.fontSize = '11px'
        more.style.color = '#57605A'
        more.textContent = `+${farmListings.length - 4} more listings`
        listEl.append(more)
      }

      const farmBtn = document.createElement('button')
      farmBtn.type = 'button'
      farmBtn.textContent = 'View farm storefront'
      farmBtn.style.marginTop = '8px'
      farmBtn.style.padding = '4px 10px'
      farmBtn.style.borderRadius = '6px'
      farmBtn.style.border = 'none'
      farmBtn.style.background = '#234F3A'
      farmBtn.style.color = '#FBFBF9'
      farmBtn.style.cursor = 'pointer'
      farmBtn.style.fontSize = '11px'
      farmBtn.addEventListener('click', () => navigate(`/farms/${farm.slug}`))

      popup.append(listEl, farmBtn)

      if (farm.is_approximate_location) {
        L.circle(pos, {
          radius: 1000,
          color: '#9A5415',
          fillColor: '#9A5415',
          fillOpacity: 0.12,
          weight: 1.5,
        }).addTo(layer)
      }

      L.marker(pos, { icon }).bindPopup(popup).addTo(layer)
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 14 })
    } else {
      map.setView([center.lat, center.lng], 12)
    }
  }, [listings, center.lat, center.lng, navigate])

  return (
    <div
      ref={containerRef}
      className={`relative z-0 w-full overflow-hidden rounded-2xl border border-border bg-surface-secondary ${heightClass}`}
      aria-label="Map of produce listings"
    />
  )
}
