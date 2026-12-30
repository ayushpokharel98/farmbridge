import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { LogOut, Mail, Send, Trash2, UserMinus } from 'lucide-react'
import { Badge } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  INVITE_ROLE_OPTIONS,
  inviteMemberSchema,
  type InviteMemberFormValues,
} from '../schemas/workspaceSchemas'
import {
  useCreateInvitation,
  useLeaveWorkspace,
  useRemoveMember,
  useRevokeInvitation,
  useUpdateMemberRole,
  useWorkspaceInvitations,
  useWorkspaceMembers,
} from '../hooks/useWorkspaces'
import type { InvitableRole, WorkspaceKind, WorkspaceRole } from '../types/workspace.types'

export interface TeamMembersSectionProps {
  kind: WorkspaceKind
  workspaceId: string
  myRole: WorkspaceRole
}

export function TeamMembersSection({ kind, workspaceId, myRole }: TeamMembersSectionProps) {
  const navigate = useNavigate()
  const membersQuery = useWorkspaceMembers(kind, workspaceId)
  const invitesQuery = useWorkspaceInvitations(kind, workspaceId)
  const createInvite = useCreateInvitation(kind, workspaceId)
  const revokeInvite = useRevokeInvitation(kind, workspaceId)
  const updateRole = useUpdateMemberRole(kind, workspaceId)
  const removeMember = useRemoveMember(kind, workspaceId)
  const leaveMutation = useLeaveWorkspace(kind, workspaceId)

  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )
  const canInvite = myRole === 'owner' || myRole === 'manager'
  const isOwner = myRole === 'owner'

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteMemberFormValues>({
    resolver: zodResolver(inviteMemberSchema),
    defaultValues: { email: '', role: 'member' },
  })

  const onInvite = async (values: InviteMemberFormValues) => {
    setFeedback(null)
    try {
      await createInvite.mutateAsync({
        email: values.email.trim().toLowerCase(),
        role: isOwner ? values.role : 'member',
      })
      reset()
      setFeedback({ variant: 'success', message: `Invitation sent to ${values.email}.` })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  const handleLeave = async () => {
    setFeedback(null)
    try {
      await leaveMutation.mutateAsync()
      navigate('/workspaces', { replace: true })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  const pendingInvites = (invitesQuery.data ?? []).filter((inv) => inv.status === 'pending')

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Team members</h3>
          {!isOwner && (
            <Button
              variant="outline"
              size="sm"
              isLoading={leaveMutation.isPending}
              onClick={() => void handleLeave()}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Leave workspace
            </Button>
          )}
        </div>

        {membersQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading members…</p>
        ) : (
          <ul className="divide-y divide-divider rounded-xl border border-border">
            {(membersQuery.data ?? []).map((member) => (
              <li
                key={member.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {member.full_name || member.email}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isOwner && member.role !== 'owner' ? (
                    <select
                      aria-label={`Role for ${member.email}`}
                      value={member.role}
                      onChange={async (e) => {
                        setFeedback(null)
                        try {
                          await updateRole.mutateAsync({
                            membershipId: member.id,
                            role: e.target.value as InvitableRole,
                          })
                          setFeedback({ variant: 'success', message: 'Member role updated.' })
                        } catch (error) {
                          setFeedback({ variant: 'error', message: normalizeApiError(error).message })
                        }
                      }}
                      className="h-8 rounded-lg border border-input-border bg-input-bg px-2 text-xs text-foreground"
                    >
                      <option value="member">Member</option>
                      <option value="manager">Manager</option>
                    </select>
                  ) : (
                    <Badge variant={member.role === 'owner' ? 'info' : 'default'}>
                      {member.role_display}
                    </Badge>
                  )}

                  {member.role !== 'owner' &&
                    (isOwner || (myRole === 'manager' && member.role === 'member')) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        isLoading={removeMember.isPending}
                        onClick={async () => {
                          setFeedback(null)
                          try {
                            await removeMember.mutateAsync(member.id)
                            setFeedback({ variant: 'success', message: 'Member removed.' })
                          } catch (error) {
                            setFeedback({
                              variant: 'error',
                              message: normalizeApiError(error).message,
                            })
                          }
                        }}
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </Button>
                    )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {canInvite && (
        <form
          onSubmit={handleSubmit(onInvite)}
          className="space-y-3 border-t border-divider pt-5"
          noValidate
        >
          <h3 className="text-sm font-semibold text-foreground">Invite a team member</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-start">
            <div className="sm:col-span-6">
              <Input
                type="email"
                placeholder="teammate@example.com"
                aria-label="Teammate email"
                error={errors.email?.message}
                {...register('email')}
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                aria-label="Invite role"
                options={isOwner ? INVITE_ROLE_OPTIONS : [{ value: 'member', label: 'Member' }]}
                {...register('role')}
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" className="w-full" isLoading={createInvite.isPending}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Send invite
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Invitations expire after 7 days. Solo owners can leave this section empty.
          </p>
        </form>
      )}

      {pendingInvites.length > 0 && (
        <div className="space-y-3 border-t border-divider pt-5">
          <h3 className="text-sm font-semibold text-foreground">Pending invitations</h3>
          <ul className="divide-y divide-divider rounded-xl border border-border">
            {pendingInvites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{invite.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {invite.role_display} · Expires{' '}
                      {new Date(invite.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                {(isOwner || (myRole === 'manager' && invite.role === 'member')) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    isLoading={revokeInvite.isPending}
                    onClick={async () => {
                      setFeedback(null)
                      try {
                        await revokeInvite.mutateAsync(invite.id)
                        setFeedback({ variant: 'success', message: 'Invitation revoked.' })
                      } catch (error) {
                        setFeedback({
                          variant: 'error',
                          message: normalizeApiError(error).message,
                        })
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
