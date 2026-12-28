import { type ChangeEvent, useRef, useState } from 'react'
import { Camera, Trash2, User } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { validateAvatarFile } from '../schemas/profileSchemas'
import { useDeleteAvatar, useUploadAvatar } from '../hooks/useProfile'

export interface AvatarUploaderProps {
  avatarUrl: string | null
  displayName: string
}

export function AvatarUploader({ avatarUrl, displayName }: AvatarUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )
  const uploadMutation = useUploadAvatar()
  const deleteMutation = useDeleteAvatar()

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFeedback(null)
    const clientError = validateAvatarFile(file)
    if (clientError) {
      setFeedback({ variant: 'error', message: clientError })
      return
    }

    try {
      await uploadMutation.mutateAsync(file)
      setFeedback({ variant: 'success', message: 'Profile picture updated.' })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  const handleRemove = async () => {
    setFeedback(null)
    try {
      await deleteMutation.mutateAsync()
      setFeedback({ variant: 'success', message: 'Profile picture removed.' })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-border bg-secondary">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={`${displayName}'s profile picture`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-secondary-foreground">
              {initials || <User className="h-8 w-8" aria-hidden="true" />}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload profile picture"
            />
            <Button
              variant="outline"
              size="sm"
              isLoading={uploadMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {avatarUrl ? 'Change photo' : 'Upload photo'}
            </Button>
            {avatarUrl && (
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
          <p className="text-xs text-muted-foreground">
            JPEG, PNG, or WebP. Max 5 MiB. Metadata is stripped automatically on upload.
          </p>
        </div>
      </div>

      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}
    </div>
  )
}
