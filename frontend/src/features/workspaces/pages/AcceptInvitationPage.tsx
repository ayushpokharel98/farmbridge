import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Check, Loader2, Mail, X } from 'lucide-react'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { Badge } from '../../../components/ui/Primitives'
import { normalizeApiError } from '../../../lib/http/errors'
import { useLogout, useSession } from '../../auth/hooks/useAuth'
import {
  useAcceptInvitationByToken,
  useDeclineInvitationByToken,
  useInvitationPreview,
} from '../hooks/useWorkspaces'

export function AcceptInvitationPage() {
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const previewQuery = useInvitationPreview(token)
  const { data: session } = useSession()
  const logoutMutation = useLogout()
  const acceptMutation = useAcceptInvitationByToken()
  const declineMutation = useDeclineInvitationByToken()
  const [actionError, setActionError] = useState<string | null>(null)
  const [declined, setDeclined] = useState(false)

  const invite = previewQuery.data
  const nextParam = encodeURIComponent(`/invitations/${token}`)
  const isAuthenticated = Boolean(session?.isAuthenticated && session?.user)

  return (
    <AuthLayout
      title={invite ? `Join ${invite.workspace_name}` : 'Workspace invitation'}
      subtitle={
        invite
          ? `${invite.inviter_name} invited you as a ${invite.role_display}.`
          : 'Checking your invitation link…'
      }
      footer={
        <Link to="/farms" className="font-medium text-primary hover:underline">
          Browse Pokhara farms
        </Link>
      }
    >
      {previewQuery.isLoading ? (
        <div className="flex flex-col items-center gap-3 py-6">
          <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Loading invitation details…</p>
        </div>
      ) : previewQuery.isError || !invite ? (
        <Alert variant="error">
          {normalizeApiError(previewQuery.error).message || 'This invitation link is invalid.'}
        </Alert>
      ) : declined ? (
        <Alert variant="info">You declined the invitation to join {invite.workspace_name}.</Alert>
      ) : !invite.is_actionable ? (
        <Alert variant="warning">
          This invitation is <strong>{invite.status}</strong> and can no longer be used.
        </Alert>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-border bg-surface-secondary p-4">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-foreground">{invite.workspace_name}</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="default">
                  {invite.workspace_type === 'farm' ? 'Farm Workspace' : 'Business Buyer'}
                </Badge>
                <Badge variant="info">{invite.role_display}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Sent to {invite.masked_email} · Expires{' '}
                {new Date(invite.expires_at).toLocaleDateString()}
              </p>
            </div>
          </div>

          {actionError && <Alert variant="error">{actionError}</Alert>}

          {!isAuthenticated ? (
            <div className="space-y-2.5">
              <p className="text-xs text-muted-foreground text-center">
                Sign in or create an account with the invited email address to accept.
              </p>
              <Link to={`/login?next=${nextParam}`} className="block">
                <Button size="lg" className="w-full">
                  Sign in to accept
                </Button>
              </Link>
              <Link to={`/signup?next=${nextParam}`} className="block">
                <Button variant="outline" size="lg" className="w-full">
                  Create account
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Button
                  size="lg"
                  className="flex-1"
                  isLoading={acceptMutation.isPending}
                  onClick={async () => {
                    setActionError(null)
                    try {
                      const result = await acceptMutation.mutateAsync(token)
                      navigate(
                        result.workspace_type === 'farm'
                          ? `/workspaces/farms/${result.workspace_id}`
                          : `/workspaces/businesses/${result.workspace_id}`,
                        { replace: true },
                      )
                    } catch (error) {
                      setActionError(normalizeApiError(error).message)
                    }
                  }}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Accept invitation
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  isLoading={declineMutation.isPending}
                  onClick={async () => {
                    setActionError(null)
                    try {
                      await declineMutation.mutateAsync(token)
                      setDeclined(true)
                    } catch (error) {
                      setActionError(normalizeApiError(error).message)
                    }
                  }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Decline
                </Button>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Signed in as <strong>{session?.user?.email}</strong>.{' '}
                <button
                  type="button"
                  onClick={() => logoutMutation.mutate()}
                  className="cursor-pointer font-medium text-primary hover:underline"
                >
                  Switch account
                </button>
              </p>
            </div>
          )}
        </div>
      )}
    </AuthLayout>
  )
}
