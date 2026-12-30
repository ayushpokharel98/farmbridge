import { type ChangeEvent, useRef, useState } from 'react'
import { Camera, ImageIcon, Trash2 } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { MAX_MEDIA_BYTES, validateImageUpload } from '../schemas/workspaceSchemas'
import { useDeleteWorkspaceMedia, useUploadWorkspaceMedia } from '../hooks/useWorkspaces'
import type { WorkspaceKind } from '../types/workspace.types'

export interface WorkspaceMediaUploaderProps {
  kind: WorkspaceKind
  workspaceId: string
  mediaType: 'logo' | 'cover'
  imageUrl: string | null
  label: string
  canEdit: boolean
}

export function WorkspaceMediaUploader({
  kind,
  workspaceId,
  mediaType,
  imageUrl,
  label,
  canEdit,
}: WorkspaceMediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )
  const uploadMutation = useUploadWorkspaceMedia(kind, workspaceId, mediaType)
  const deleteMutation = useDeleteWorkspaceMedia(kind, workspaceId, mediaType)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFeedback(null)
    const err = validateImageUpload(file, MAX_MEDIA_BYTES)
    if (err) {
      setFeedback({ variant: 'error', message: err })
      return
    }
    try {
      await uploadMutation.mutateAsync(file)
      setFeedback({ variant: 'success', message: `${label} updated.` })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  const handleRemove = async () => {
    setFeedback(null)
    try {
      await deleteMutation.mutateAsync()
      setFeedback({ variant: 'success', message: `${label} removed.` })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <div className="space-y-2.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div
          className={`overflow-hidden rounded-xl border border-border bg-secondary flex items-center justify-center shrink-0 ${
            mediaType === 'cover' ? 'h-24 w-48' : 'h-20 w-20'
          }`}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={label} className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          )}
        </div>

        {canEdit && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-2">
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
                aria-label={`Upload ${label}`}
              />
              <Button
                variant="outline"
                size="sm"
                isLoading={uploadMutation.isPending}
                onClick={() => inputRef.current?.click()}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {imageUrl ? 'Replace' : 'Upload'}
              </Button>
              {imageUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={deleteMutation.isPending}
                  onClick={handleRemove}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Remove
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">JPEG, PNG, or WebP. Max 5 MiB.</p>
          </div>
        )}
      </div>
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}
    </div>
  )
}
