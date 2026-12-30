import { type ChangeEvent, useRef, useState } from 'react'
import { ExternalLink, Trash2, UploadCloud } from 'lucide-react'
import { Badge } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Select } from '../../../components/ui/Select'
import { Input } from '../../../components/ui/Input'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  MAX_VERIFICATION_DOC_BYTES,
  VERIFICATION_DOC_TYPE_OPTIONS,
  validateImageUpload,
} from '../schemas/workspaceSchemas'
import {
  useDeleteVerificationDocument,
  useUploadVerificationDocument,
  useVerificationDocuments,
} from '../hooks/useWorkspaces'
import { VerificationBadge } from './VerificationBadge'
import type {
  VerificationDocumentTypeValue,
  VerificationStatus,
  WorkspaceKind,
  WorkspaceRole,
} from '../types/workspace.types'

export interface VerificationDocumentsSectionProps {
  kind: WorkspaceKind
  workspaceId: string
  myRole: WorkspaceRole
  verificationStatus: VerificationStatus
  rejectionReason: string
}

export function VerificationDocumentsSection({
  kind,
  workspaceId,
  myRole,
  verificationStatus,
  rejectionReason,
}: VerificationDocumentsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [docType, setDocType] = useState<VerificationDocumentTypeValue>(
    kind === 'farm' ? 'citizenship_front' : 'business_registration',
  )
  const [caption, setCaption] = useState('')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const docsQuery = useVerificationDocuments(kind, workspaceId)
  const uploadMutation = useUploadVerificationDocument(kind, workspaceId)
  const deleteMutation = useDeleteVerificationDocument(kind, workspaceId)

  const canEdit = myRole === 'owner' || myRole === 'manager'
  const activeCount = (docsQuery.data ?? []).filter(
    (d) => d.status === 'pending' || d.status === 'approved',
  ).length

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFeedback(null)
    const err = validateImageUpload(file, MAX_VERIFICATION_DOC_BYTES)
    if (err) {
      setFeedback({ variant: 'error', message: err })
      return
    }

    try {
      await uploadMutation.mutateAsync({ document_type: docType, file, caption })
      setCaption('')
      setFeedback({
        variant: 'success',
        message: 'Verification image uploaded and submitted for admin review.',
      })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Verification status</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Verification is optional—you can trade right away, or upload images to earn a{' '}
            {kind === 'farm' ? 'Verified Farm' : 'Verified Business'} badge.
          </p>
        </div>
        <VerificationBadge status={verificationStatus} kind={kind} />
      </div>

      {verificationStatus === 'rejected' && rejectionReason && (
        <Alert variant="warning" title="Updates requested">
          {rejectionReason}
        </Alert>
      )}

      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      {canEdit && activeCount < 3 && (
        <div className="space-y-3 rounded-xl border border-border bg-surface-secondary p-4">
          <p className="text-sm font-medium text-foreground">
            Upload verification image ({activeCount}/3 active)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Document type"
              options={VERIFICATION_DOC_TYPE_OPTIONS}
              value={docType}
              onChange={(e) => setDocType(e.target.value as VerificationDocumentTypeValue)}
            />
            <Input
              label="Caption (optional)"
              placeholder="e.g. Front side of citizenship"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload verification image"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              isLoading={uploadMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              Choose image
            </Button>
            <span className="text-xs text-muted-foreground">
              Images only (JPEG, PNG, WebP). Max 10 MiB. Stored privately with metadata stripped.
            </span>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Submitted documents</h3>
        {docsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading documents…</p>
        ) : (docsQuery.data ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No verification images submitted yet.
          </p>
        ) : (
          <ul className="divide-y divide-divider rounded-xl border border-border">
            {(docsQuery.data ?? []).map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {doc.document_type_display}
                    </span>
                    <Badge
                      variant={
                        doc.status === 'approved'
                          ? 'success'
                          : doc.status === 'rejected'
                            ? 'error'
                            : 'warning'
                      }
                    >
                      {doc.status_display}
                    </Badge>
                  </div>
                  {doc.caption && <p className="text-xs text-muted-foreground">{doc.caption}</p>}
                  {doc.rejection_reason && (
                    <p className="text-xs text-error-fg">Note: {doc.rejection_reason}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {doc.preview_url && (
                    <a
                      href={doc.preview_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview
                    </a>
                  )}
                  {canEdit && doc.status !== 'approved' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={deleteMutation.isPending}
                      onClick={async () => {
                        setFeedback(null)
                        try {
                          await deleteMutation.mutateAsync(doc.id)
                          setFeedback({ variant: 'success', message: 'Document removed.' })
                        } catch (error) {
                          setFeedback({
                            variant: 'error',
                            message: normalizeApiError(error).message,
                          })
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
