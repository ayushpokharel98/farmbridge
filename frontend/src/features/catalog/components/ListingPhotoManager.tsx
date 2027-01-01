import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Star, Trash2 } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { Badge } from '../../../components/ui/Primitives'
import { normalizeApiError } from '../../../lib/http/errors'
import { MAX_LISTING_PHOTOS } from '../constants/catalogConstants'
import { validateListingPhotoFile } from '../schemas/catalogSchemas'
import {
  useDeleteListingPhoto,
  useReorderListingPhotos,
  useUploadListingPhoto,
} from '../hooks/useCatalog'
import type { ListingPhoto } from '../types/catalog.types'

export interface ListingPhotoManagerProps {
  farmId: string
  listingId: string
  photos: ListingPhoto[]
  canEdit: boolean
}

export function ListingPhotoManager({
  farmId,
  listingId,
  photos,
  canEdit,
}: ListingPhotoManagerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const uploadMutation = useUploadListingPhoto(farmId, listingId)
  const reorderMutation = useReorderListingPhotos(farmId, listingId)
  const deleteMutation = useDeleteListingPhoto(farmId, listingId)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const sortedPhotos = [...photos].sort((a, b) => a.sort_order - b.sort_order)
  const canAddMore = canEdit && sortedPhotos.length < MAX_LISTING_PHOTOS

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    setNotice(null)
    const validationErr = validateListingPhotoFile(file)
    if (validationErr) {
      setError(validationErr)
      return
    }

    try {
      await uploadMutation.mutateAsync({ file })
      setNotice('Photo uploaded and sanitized.')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function movePhoto(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= sortedPhotos.length) return
    const nextOrder = [...sortedPhotos]
    const [moved] = nextOrder.splice(index, 1)
    nextOrder.splice(target, 0, moved)

    setError(null)
    setNotice(null)
    try {
      await reorderMutation.mutateAsync({ ordered_ids: nextOrder.map((p) => p.id) })
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function setPrimary(photoId: string) {
    setError(null)
    setNotice(null)
    try {
      await reorderMutation.mutateAsync({ primary_photo_id: photoId })
      setNotice('Primary photo updated.')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  async function removePhoto(photoId: string) {
    setError(null)
    setNotice(null)
    try {
      await deleteMutation.mutateAsync(photoId)
      setNotice('Photo removed.')
    } catch (err) {
      setError(normalizeApiError(err).message)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Listing photos ({sortedPhotos.length}/{MAX_LISTING_PHOTOS})
          </h3>
          <p className="text-xs text-muted-foreground">
            Optional JPEG, PNG, or WebP images (max 5 MiB each). EXIF metadata is stripped
            automatically.
          </p>
        </div>

        {canAddMore && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={uploadMutation.isPending}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              Add photo
            </Button>
          </>
        )}
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {sortedPhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-secondary/50 p-6 text-center text-xs text-muted-foreground">
          No photos uploaded yet. Your listing can still be published with a clean category
          placeholder.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sortedPhotos.map((photo, index) => (
            <div
              key={photo.id}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="relative h-36 bg-surface-secondary">
                {photo.url ? (
                  <img
                    src={photo.url}
                    alt={photo.caption || `Produce photo ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    Unavailable
                  </div>
                )}
                {photo.is_primary && (
                  <Badge variant="success" className="absolute left-2 top-2 gap-1 shadow-xs">
                    <Star className="h-3 w-3" aria-hidden="true" />
                    Primary
                  </Badge>
                )}
              </div>

              {canEdit && (
                <div className="flex items-center justify-between gap-1 border-t border-divider p-2">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={index === 0 || reorderMutation.isPending}
                      aria-label="Move photo left"
                      onClick={() => movePhoto(index, -1)}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={index === sortedPhotos.length - 1 || reorderMutation.isPending}
                      aria-label="Move photo right"
                      onClick={() => movePhoto(index, 1)}
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {!photo.is_primary && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={reorderMutation.isPending}
                        onClick={() => setPrimary(photo.id)}
                      >
                        Set primary
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deleteMutation.isPending}
                      aria-label="Delete photo"
                      onClick={() => removePhoto(photo.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
