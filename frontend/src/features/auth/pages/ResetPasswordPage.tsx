import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, XCircle } from 'lucide-react'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { PasswordInput } from '../../../components/ui/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError, normalizeApiError } from '../../../lib/http/errors'
import { resetPasswordSchema, type ResetPasswordFormValues } from '../schemas/authSchemas'
import { useConfirmPasswordReset, useValidatePasswordResetKey } from '../hooks/useAuth'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'

export function ResetPasswordPage() {
  const { key = '' } = useParams<{ key: string }>()
  const decodedKey = decodeURIComponent(key)
  const navigate = useNavigate()
  const keyQuery = useValidatePasswordResetKey(decodedKey)
  const confirmMutation = useConfirmPasswordReset()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const passwordValue = useWatch({ control, name: 'password' }) ?? ''

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setFormError(null)
    try {
      await confirmMutation.mutateAsync({
        key: decodedKey,
        password: values.password,
      })
      navigate('/login?reset=1', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.password) {
        setError('password', { message: error.fieldErrors.password })
        return
      }
      setFormError(normalizeApiError(error).message)
    }
  }

  return (
    <AuthLayout
      title={keyQuery.isError ? 'Reset link expired' : 'Choose a new password'}
      subtitle={
        keyQuery.isError
          ? 'This password reset link is invalid, expired, or has already been used.'
          : 'Enter a strong new password for your FarmBridge account.'
      }
      footer={
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      {keyQuery.isLoading ? (
        <div className="flex flex-col items-center gap-3 py-6">
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Validating reset link…</p>
        </div>
      ) : keyQuery.isError ? (
        <div className="space-y-4 text-center">
          <div className="flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-error-bg text-error-fg">
              <XCircle className="h-7 w-7" aria-hidden="true" />
            </div>
          </div>
          <Alert variant="error" className="text-left">
            {normalizeApiError(keyQuery.error).message}
          </Alert>
          <Link to="/forgot-password" className="block">
            <Button className="w-full">Request a new reset link</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="space-y-2">
            <PasswordInput
              label="New password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordStrengthMeter password={passwordValue} />
          </div>

          <PasswordInput
            label="Confirm new password"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <Button
            type="submit"
            size="lg"
            className="w-full"
            isLoading={confirmMutation.isPending}
          >
            Reset password
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
