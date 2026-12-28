import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { PasswordInput } from '../../../components/ui/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError, normalizeApiError } from '../../../lib/http/errors'
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from '../../auth/schemas/authSchemas'
import { useChangePassword } from '../../auth/hooks/useAuth'
import { PasswordStrengthMeter } from '../../auth/components/PasswordStrengthMeter'

export function ChangePasswordSection() {
  const changeMutation = useChangePassword()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  const newPassword = useWatch({ control, name: 'new_password' }) ?? ''

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setFeedback(null)
    try {
      await changeMutation.mutateAsync({
        current_password: values.current_password,
        new_password: values.new_password,
      })
      reset()
      setFeedback({
        variant: 'success',
        message: 'Your password has been updated. Other active sessions were signed out.',
      })
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fieldErrors.current_password) {
          setError('current_password', { message: error.fieldErrors.current_password })
        }
        if (error.fieldErrors.new_password) {
          setError('new_password', { message: error.fieldErrors.new_password })
        }
        if (!error.fieldErrors.current_password && !error.fieldErrors.new_password) {
          setFeedback({ variant: 'error', message: error.message })
        }
        return
      }
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-md space-y-4" noValidate>
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      <PasswordInput
        label="Current password"
        autoComplete="current-password"
        error={errors.current_password?.message}
        {...register('current_password')}
      />

      <div className="space-y-2">
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          error={errors.new_password?.message}
          {...register('new_password')}
        />
        <PasswordStrengthMeter password={newPassword} />
      </div>

      <PasswordInput
        label="Confirm new password"
        autoComplete="new-password"
        error={errors.confirm_password?.message}
        {...register('confirm_password')}
      />

      <div className="pt-2">
        <Button type="submit" isLoading={changeMutation.isPending}>
          Update password
        </Button>
      </div>
    </form>
  )
}
