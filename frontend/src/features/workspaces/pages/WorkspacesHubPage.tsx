import { useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Building2,
  Check,
  Loader2,
  Mail,
  MapPin,
  Plus,
  ShoppingBag,
  Sprout,
  X,
} from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { Badge, Card } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  useAcceptInvitationById,
  useDeclineInvitationById,
  useMyWorkspaces,
} from '../hooks/useWorkspaces'
import { VerificationBadge } from '../components/VerificationBadge'

export function WorkspacesHubPage() {
  const summaryQuery = useMyWorkspaces()
  const acceptMutation = useAcceptInvitationById()
  const declineMutation = useDeclineInvitationById()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My workspaces</h1>
          <p className="text-sm text-muted-foreground">
            Participate as a producer, a business buyer, and an individual buyer from one
            FarmBridge account.
          </p>
        </div>

        {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

        {summaryQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : summaryQuery.isError || !summaryQuery.data ? (
          <Alert variant="error">{normalizeApiError(summaryQuery.error).message}</Alert>
        ) : (
          <>
            {summaryQuery.data.pending_invitations.length > 0 && (
              <Card className="border-accent/40 bg-accent-subtle/40 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Mail className="h-4 w-4 text-accent" aria-hidden="true" />
                  Pending team invitations
                </div>
                <ul className="space-y-2">
                  {summaryQuery.data.pending_invitations.map((invite) => (
                    <li
                      key={invite.id}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {invite.workspace_name}{' '}
                          <span className="font-normal text-muted-foreground">
                            ({invite.workspace_type === 'farm' ? 'Farm' : 'Business'} ·{' '}
                            {invite.role_display})
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Invited by {invite.inviter_name}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          isLoading={acceptMutation.isPending}
                          onClick={async () => {
                            setFeedback(null)
                            try {
                              await acceptMutation.mutateAsync(invite.id)
                              setFeedback({
                                variant: 'success',
                                message: `Joined ${invite.workspace_name}.`,
                              })
                            } catch (error) {
                              setFeedback({
                                variant: 'error',
                                message: normalizeApiError(error).message,
                              })
                            }
                          }}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Accept
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={declineMutation.isPending}
                          onClick={async () => {
                            setFeedback(null)
                            try {
                              await declineMutation.mutateAsync(invite.id)
                              setFeedback({ variant: 'success', message: 'Invitation declined.' })
                            } catch (error) {
                              setFeedback({
                                variant: 'error',
                                message: normalizeApiError(error).message,
                              })
                            }
                          }}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          Decline
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Farm / Producer Section */}
              <Card className="flex flex-col p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary">
                    <Sprout className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {summaryQuery.data.can_create_farm && (
                    <Link to="/workspaces/farms/new">
                      <Button size="sm" variant="outline">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Create farm
                      </Button>
                    </Link>
                  )}
                </div>

                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Farm / Producer Workspaces
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Required to showcase and sell ready-stock produce. You can own 1 farm and
                    join others by invite.
                  </p>
                </div>

                {summaryQuery.data.farms.length === 0 ? (
                  <p className="mt-auto rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No farm workspace yet.
                  </p>
                ) : (
                  <ul className="mt-auto space-y-2.5">
                    {summaryQuery.data.farms.map((farm) => (
                      <li key={farm.id}>
                        <Link
                          to={`/workspaces/farms/${farm.id}`}
                          className="block rounded-xl border border-border bg-surface-secondary/50 p-3 transition-colors hover:border-primary/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {farm.name}
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge variant="default">{farm.my_role}</Badge>
                            <VerificationBadge
                              status={farm.verification_status}
                              kind="farm"
                              compact
                            />
                          </div>
                        </Link>
                        <Link
                          to={`/workspaces/farms/${farm.id}?tab=listings`}
                          className="mt-1.5 inline-flex items-center gap-1 px-1 text-xs font-medium text-primary hover:underline"
                        >
                          Manage produce listings
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* Business Buyer Section */}
              <Card className="flex flex-col p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-subtle text-accent">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {summaryQuery.data.can_create_business && (
                    <Link to="/workspaces/businesses/new">
                      <Button size="sm" variant="outline">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Create business
                      </Button>
                    </Link>
                  )}
                </div>

                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Business Buyer Workspaces
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    For hotels, restaurants, wholesalers, retailers, and cooperatives buying in
                    volume.
                  </p>
                </div>

                {summaryQuery.data.businesses.length === 0 ? (
                  <p className="mt-auto rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No business buyer workspace yet.
                  </p>
                ) : (
                  <ul className="mt-auto space-y-2.5">
                    {summaryQuery.data.businesses.map((biz) => (
                      <li key={biz.id}>
                        <Link
                          to={`/workspaces/businesses/${biz.id}`}
                          className="block rounded-xl border border-border bg-surface-secondary/50 p-3 transition-colors hover:border-primary/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {biz.name}
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge variant="default">{biz.my_role}</Badge>
                            <VerificationBadge
                              status={biz.verification_status}
                              kind="business"
                              compact
                            />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* Individual Buyer Profile */}
              <Card className="flex flex-col p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-info-bg text-info-fg">
                    <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <Link to="/workspaces/individual-buyer">
                    <Button size="sm" variant="outline">
                      {summaryQuery.data.individual_buyer ? 'Edit' : 'Set up'}
                    </Button>
                  </Link>
                </div>

                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Individual Buyer Profile
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    A lightweight profile with your Nepal delivery pin required for personal
                    orders.
                  </p>
                </div>

                {summaryQuery.data.individual_buyer ? (
                  <div className="mt-auto rounded-xl border border-border bg-surface-secondary/50 p-3 space-y-1">
                    <Badge variant="success">Ready to buy</Badge>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                      {summaryQuery.data.individual_buyer.municipality},{' '}
                      {summaryQuery.data.individual_buyer.district}
                    </p>
                  </div>
                ) : (
                  <p className="mt-auto rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    Not configured yet.
                  </p>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  )
}
