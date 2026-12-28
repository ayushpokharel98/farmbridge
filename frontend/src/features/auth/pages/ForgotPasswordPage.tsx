import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Input } from '../../../components/ui/Input'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { emailOnlySchema, type EmailOnlyFormValues } from '../schemas/authSchemas'
import { useRequestPasswordReset } from '../hooks/useAuth'

export function ForgotPasswordPage() {
  const resetMutation = useRequestPasswordReset()
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailOnlyFormValues>({
    resolver: zodResolver(emailOnlySchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: EmailOnlyFormValues) => {
    setFormError(null)
    const normalized = values.email.trim().toLowerCase()
    try {
      await resetMutation.mutateAsync(normalized)
      setSubmittedEmail(normalized)
    } catch (error) {
      setFormError(normalizeApiError(error).message)
    }
  }

  return (
    <AuthLayout
      title={submittedEmail ? 'Check your email' : 'Forgot your password?'}
      subtitle={
        submittedEmail
          ? 'If an account matches that address, we have sent reset instructions.'
          : 'Enter your account email and we will send a single-use password reset link.'
      }
      footer={
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {submittedEmail ? (
        <div className="space-y-4 text-center">
          <div className="flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
              <MailCheck className="h-7 w-7" aria-hidden="true" />
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            If a FarmBridge account exists for <strong>{submittedEmail}</strong>, a
            password reset link has been sent. The link expires in 30 minutes.
          </p>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setSubmittedEmail(null)}
          >
            Try a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && <Alert variant="error">{formError}</Alert>}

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
            size="lg"
            className="w-full"
            isLoading={resetMutation.isPending}
          >
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
