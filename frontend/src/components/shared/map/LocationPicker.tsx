import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { LocateFixed, MapPin } from 'lucide-react'
import { Button } from '../../ui/Button'
import { POKHARA_CENTER } from './constants'

function createPinIcon(approximate = false): L.DivIcon {
  const fill = approximate ? '#9A5415' : '#234F3A'
  return L.divIcon({
    className: 'farmbridge-map-pin',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${fill};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

export interface LocationPickerProps {
  latitude: number | null
  longitude: number | null
  onChange?: (coords: { latitude: number; longitude: number }) => void
  approximate?: boolean
  readOnly?: boolean
  error?: string
  heightClass?: string
}

export function LocationPicker({
  latitude,
  longitude,
  onChange,
  approximate = false,
  readOnly = false,
  error,
  heightClass = 'h-64',
}: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const circleRef = useRef<L.Circle | null>(null)
  const onChangeRef = useRef(onChange)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const initialLat = latitude ?? POKHARA_CENTER.lat
    const initialLng = longitude ?? POKHARA_CENTER.lng
    const initialZoom = latitude !== null && longitude !== null ? 14 : 12

    const map = L.map(el, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
      scrollWheelZoom: !readOnly,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    if (!readOnly) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const nextLat = Number(event.latlng.lat.toFixed(6))
        const nextLng = Number(event.latlng.lng.toFixed(6))
        onChangeRef.current?.({ latitude: nextLat, longitude: nextLng })
      })
    }

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      circleRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (latitude === null || longitude === null) {
      markerRef.current?.remove()
      markerRef.current = null
      circleRef.current?.remove()
      circleRef.current = null
      return
    }

    const position: L.LatLngExpression = [latitude, longitude]

    if (approximate) {
      markerRef.current?.remove()
      markerRef.current = null
      if (!circleRef.current) {
        circleRef.current = L.circle(position, {
          radius: 1000,
          color: '#9A5415',
          fillColor: '#9A5415',
          fillOpacity: 0.16,
          weight: 2,
        }).addTo(map)
      } else {
        circleRef.current.setLatLng(position)
      }
    } else {
      circleRef.current?.remove()
      circleRef.current = null
      if (!markerRef.current) {
        markerRef.current = L.marker(position, {
          draggable: !readOnly,
          icon: createPinIcon(false),
        }).addTo(map)
        if (!readOnly) {
          markerRef.current.on('dragend', () => {
            const pos = markerRef.current?.getLatLng()
            if (pos) {
              onChangeRef.current?.({
                latitude: Number(pos.lat.toFixed(6)),
                longitude: Number(pos.lng.toFixed(6)),
              })
            }
          })
        }
      } else {
        markerRef.current.setLatLng(position)
      }
    }

    map.setView(position, Math.max(map.getZoom(), 13), { animate: false })
  }, [latitude, longitude, approximate, readOnly])

  const handleUseCurrentLocation = () => {
    if (readOnly || !navigator.geolocation) {
      setGeoError('Geolocation is not supported in this browser. Click the map to drop a pin.')
      return
    }
    setGeoError(null)
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        onChange?.({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        })
      },
      () => {
        setLocating(false)
        setGeoError('Unable to access your location. Please click the map to place a pin.')
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {latitude !== null && longitude !== null ? (
            <span className="font-mono text-foreground">
              {latitude.toFixed(approximate ? 2 : 5)}, {longitude.toFixed(approximate ? 2 : 5)}
              {approximate ? ' (approx. ~1 km)' : ''}
            </span>
          ) : (
            <span>Click the map to place your pin (default: Pokhara)</span>
          )}
        </div>
        {!readOnly && (
          <Button
            variant="outline"
            size="sm"
            isLoading={locating}
            onClick={handleUseCurrentLocation}
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            Use my location
          </Button>
        )}
      </div>

      <div
        ref={containerRef}
        className={`relative z-0 w-full overflow-hidden rounded-xl border ${
          error ? 'border-error' : 'border-input-border'
        } ${heightClass} bg-surface-secondary`}
        aria-label={readOnly ? 'Farm location map' : 'Interactive location pin picker'}
      />

      {geoError && <p className="text-xs text-warning-fg">{geoError}</p>}
      {error && (
        <p role="alert" className="text-xs text-error-fg">
          {error}
        </p>
      )}
    </div>
  )
}
