import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, Plus, Send, Star, Trash2 } from 'lucide-react'
import { Badge } from '../../../components/ui/Primitives'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Alert } from '../../../components/ui/Alert'
import { isReauthRequiredError, normalizeApiError } from '../../../lib/http/errors'
import { emailOnlySchema, type EmailOnlyFormValues } from '../../auth/schemas/authSchemas'
import {
  useAddEmail,
  useDeleteEmail,
  useEmailAddresses,
  useMarkEmailPrimary,
  useResendAccountEmail,
} from '../../auth/hooks/useAuth'
import { ReauthenticateModal } from '../../auth/components/ReauthenticateModal'

type PendingEmailAction =
  | { type: 'add'; email: string }
  | { type: 'resend'; email: string }
  | { type: 'primary'; email: string }
  | { type: 'delete'; email: string }

export function EmailManagementSection() {
  const emailsQuery = useEmailAddresses()
  const addMutation = useAddEmail()
  const resendMutation = useResendAccountEmail()
  const primaryMutation = useMarkEmailPrimary()
  const deleteMutation = useDeleteEmail()

  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )
  const [pendingAction, setPendingAction] = useState<PendingEmailAction | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EmailOnlyFormValues>({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: '' },
  })

  const executeAction = async (action: PendingEmailAction) => {
    setFeedback(null)
    try {
      if (action.type === 'add') {
        await addMutation.mutateAsync(action.email)
        reset()
        setFeedback({
          variant: 'success',
          message: `Verification email sent to ${action.email}.`,
        })
      } else if (action.type === 'resend') {
        await resendMutation.mutateAsync(action.email)
        setFeedback({
          variant: 'success',
          message: `A verification link has been sent to ${action.email}.`,
        })
      } else if (action.type === 'primary') {
        await primaryMutation.mutateAsync(action.email)
        setFeedback({
          variant: 'success',
          message: `${action.email} is now your primary email address.`,
        })
      } else {
        await deleteMutation.mutateAsync(action.email)
        setFeedback({ variant: 'success', message: `Removed ${action.email}.` })
      }
    } catch (error) {
      if (isReauthRequiredError(error)) {
        setPendingAction(action)
        return
      }
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Email addresses</h3>
        {emailsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading email addresses…</p>
        ) : emailsQuery.isError ? (
          <Alert variant="error">{normalizeApiError(emailsQuery.error).message}</Alert>
        ) : (
          <ul className="divide-y divide-divider rounded-xl border border-border">
            {(emailsQuery.data ?? []).map((item) => (
              <li
                key={item.email}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.email}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {item.primary && <Badge variant="info">Primary</Badge>}
                      <Badge variant={item.verified ? 'success' : 'warning'}>
                        {item.verified ? 'Verified' : 'Unverified'}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!item.verified && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={resendMutation.isPending}
                      onClick={() => void executeAction({ type: 'resend', email: item.email })}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Verify
                    </Button>
                  )}
                  {item.verified && !item.primary && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={primaryMutation.isPending}
                      onClick={() => void executeAction({ type: 'primary', email: item.email })}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Make primary
                    </Button>
                  )}
                  {!item.primary && (
                    <Button
                      variant="ghost"
                      size="sm"
                      isLoading={deleteMutation.isPending}
                      onClick={() => void executeAction({ type: 'delete', email: item.email })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        onSubmit={handleSubmit((values) =>
          executeAction({ type: 'add', email: values.email.trim().toLowerCase() }),
        )}
        className="space-y-3 border-t border-divider pt-5"
        noValidate
      >
        <h3 className="text-sm font-semibold text-foreground">Add another email</h3>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1">
            <Input
              type="email"
              placeholder="name@company.com"
              aria-label="New email address"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>
          <Button type="submit" isLoading={addMutation.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add email
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          You may be asked to confirm your password before modifying email addresses.
        </p>
      </form>

      <ReauthenticateModal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onVerified={() => {
          const action = pendingAction
          setPendingAction(null)
          if (action) {
            void executeAction(action)
          }
        }}
      />
    </div>
  )
}
