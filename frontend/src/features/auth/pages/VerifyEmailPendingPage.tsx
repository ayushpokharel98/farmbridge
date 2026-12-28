import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Input } from '../../../components/ui/Input'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { normalizeApiError } from '../../../lib/http/errors'
import { emailOnlySchema, type EmailOnlyFormValues } from '../schemas/authSchemas'
import { useResendVerification } from '../hooks/useAuth'
import { ResendCooldownButton } from '../components/ResendCooldownButton'

interface LocationState {
  email?: string
  fromSignup?: boolean
}

export function VerifyEmailPendingPage() {
  const location = useLocation()
  const state = (location.state as LocationState | null) ?? null
  const resendMutation = useResendVerification()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<EmailOnlyFormValues>({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: state?.email ?? '' },
  })

  const sendForEmail = async (email: string) => {
    setFeedback(null)
    try {
      const response = await resendMutation.mutateAsync(email.trim().toLowerCase())
      setFeedback({ variant: 'success', message: response.detail })
    } catch (error) {
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
      throw error
    }
  }

  const onSubmit = async (values: EmailOnlyFormValues) => {
    try {
      await sendForEmail(values.email)
    } catch {
      // Feedback already populated above.
    }
  }

  return (
    <AuthLayout
      title={state?.fromSignup ? 'Check your email' : 'Verify your email'}
      subtitle={
        state?.email
          ? `We sent a verification link to ${state.email}.`
          : 'Enter your email address to request a fresh verification link.'
      }
      footer={
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <div className="space-y-5">
        <div className="flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
            <MailCheck className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>

        <p className="text-center text-sm leading-relaxed text-muted-foreground">
          Click the link in your email to activate your FarmBridge account. Verification
          links expire after 24 hours. Be sure to check your spam or junk folder if it
          does not arrive within a minute.
        </p>

        {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

        {state?.fromSignup && state.email ? (
          <ResendCooldownButton
            className="w-full"
            initialCooldownSeconds={30}
            cooldownSeconds={60}
            isLoading={resendMutation.isPending}
            onResend={async () => {
              await sendForEmail(getValues('email') || state.email!)
            }}
          />
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
            />
            <Button
              type="submit"
              className="w-full"
              isLoading={resendMutation.isPending}
            >
              Send verification link
            </Button>
          </form>
        )}
      </div>
    </AuthLayout>
  )
}
