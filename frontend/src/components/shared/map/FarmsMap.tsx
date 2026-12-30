import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { useNavigate } from 'react-router'
import { POKHARA_CENTER } from './constants'
import type { PublicFarm } from '../../../features/workspaces/types/workspace.types'

export interface FarmsMapProps {
  farms: PublicFarm[]
  center?: { lat: number; lng: number }
  heightClass?: string
}

export function FarmsMap({ farms, center = POKHARA_CENTER, heightClass = 'h-[460px]' }: FarmsMapProps) {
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
    const bounds: L.LatLngExpression[] = []

    for (const farm of farms) {
      if (farm.latitude === null || farm.longitude === null) continue
      const pos: L.LatLngExpression = [farm.latitude, farm.longitude]
      bounds.push(pos)

      const color = farm.is_verified ? '#234F3A' : farm.is_approximate_location ? '#9A5415' : '#255D7E'
      const icon = L.divIcon({
        className: 'farmbridge-farm-pin',
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      })

      const popupContent = document.createElement('div')
      popupContent.style.minWidth = '180px'
      const title = document.createElement('strong')
      title.textContent = farm.name
      const meta = document.createElement('div')
      meta.style.fontSize = '12px'
      meta.style.marginTop = '4px'
      meta.style.color = '#57605A'
      meta.textContent = [
        `${farm.municipality}, ${farm.district}`,
        farm.distance_km !== null ? `${farm.distance_km} km away` : null,
        farm.is_approximate_location ? 'Approx. location' : null,
      ]
        .filter(Boolean)
        .join(' · ')

      const linkBtn = document.createElement('button')
      linkBtn.type = 'button'
      linkBtn.textContent = 'View storefront'
      linkBtn.style.marginTop = '8px'
      linkBtn.style.padding = '4px 10px'
      linkBtn.style.borderRadius = '6px'
      linkBtn.style.border = 'none'
      linkBtn.style.background = '#234F3A'
      linkBtn.style.color = '#FBFBF9'
      linkBtn.style.cursor = 'pointer'
      linkBtn.style.fontSize = '12px'
      linkBtn.addEventListener('click', () => navigate(`/farms/${farm.slug}`))

      popupContent.append(title, meta, linkBtn)

      if (farm.is_approximate_location) {
        L.circle(pos, {
          radius: 1000,
          color: '#9A5415',
          fillColor: '#9A5415',
          fillOpacity: 0.12,
          weight: 1.5,
        }).addTo(layer)
      }

      L.marker(pos, { icon }).bindPopup(popupContent).addTo(layer)
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 14 })
    } else {
      map.setView([center.lat, center.lng], 12)
    }
  }, [farms, center.lat, center.lng, navigate])

  return (
    <div
      ref={containerRef}
      className={`relative z-0 w-full overflow-hidden rounded-2xl border border-border bg-surface-secondary ${heightClass}`}
      aria-label="Map of Pokhara farms"
    />
  )
}
