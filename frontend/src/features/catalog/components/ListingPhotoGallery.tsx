import { useState } from 'react'
import { ShoppingBasket } from 'lucide-react'
import type { ListingPhoto } from '../types/catalog.types'

export interface ListingPhotoGalleryProps {
  photos: ListingPhoto[]
  title: string
  categoryLabel: string
}

export function ListingPhotoGallery({
  photos,
  title,
  categoryLabel,
}: ListingPhotoGalleryProps) {
  const validPhotos = photos.filter((p) => Boolean(p.url))
  const defaultPhotoId =
    validPhotos.find((p) => p.is_primary)?.id ?? validPhotos[0]?.id ?? null
  const [selectedId, setSelectedId] = useState<string | null>(defaultPhotoId)

  const activePhoto =
    validPhotos.find((p) => p.id === selectedId) ?? validPhotos[0] ?? null

  if (!activePhoto) {
    return (
      <div className="flex h-72 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-secondary/50 text-primary sm:h-96">
        <ShoppingBasket className="h-12 w-12 opacity-60" aria-hidden="true" />
        <p className="text-sm font-medium text-secondary-foreground">{categoryLabel}</p>
        <p className="text-xs text-muted-foreground">No photos uploaded yet</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-border bg-surface-secondary">
        <img
          src={activePhoto.url ?? ''}
          alt={activePhoto.caption || title}
          className="h-72 w-full object-cover sm:h-96"
        />
      </div>

      {validPhotos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {validPhotos.map((photo, index) => {
            const isSelected = photo.id === activePhoto.id
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedId(photo.id)}
                aria-label={`View photo ${index + 1}`}
                className={`h-16 w-16 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-colors ${
                  isSelected
                    ? 'border-primary ring-2 ring-ring/30'
                    : 'border-border hover:border-primary/50'
                }`}
              >
                <img
                  src={photo.url ?? ''}
                  alt={photo.caption || `${title} photo ${index + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
