import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Input } from '../../../components/ui/Input'
import { PasswordInput } from '../../../components/ui/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError } from '../../../lib/http/errors'
import { signupSchema, type SignupFormValues } from '../schemas/authSchemas'
import { useSignup } from '../hooks/useAuth'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'

export function SignupPage() {
  const navigate = useNavigate()
  const signupMutation = useSignup()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  })

  const passwordValue = useWatch({ control, name: 'password' }) ?? ''

  const onSubmit = async (values: SignupFormValues) => {
    setFormError(null)
    try {
      await signupMutation.mutateAsync({
        first_name: values.first_name,
        last_name: values.last_name,
        email: values.email.trim().toLowerCase(),
        password: values.password,
      })
      navigate('/verify-email', {
        replace: true,
        state: { email: values.email.trim().toLowerCase(), fromSignup: true },
      })
    } catch (error) {
      if (error instanceof ApiError) {
        const knownFields: Array<keyof SignupFormValues> = [
          'first_name',
          'last_name',
          'email',
          'password',
        ]
        let mapped = false
        for (const field of knownFields) {
          if (error.fieldErrors[field]) {
            setError(field, { message: error.fieldErrors[field] })
            mapped = true
          }
        }
        if (!mapped) {
          setFormError(error.message)
        }
      } else {
        setFormError('Could not create your account. Please try again.')
      }
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join FarmBridge with your email address to get started."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {formError && <Alert variant="error">{formError}</Alert>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="First name"
            autoComplete="given-name"
            placeholder="Aarav"
            error={errors.first_name?.message}
            {...register('first_name')}
          />
          <Input
            label="Last name"
            autoComplete="family-name"
            placeholder="Gurung"
            error={errors.last_name?.message}
            {...register('last_name')}
          />
        </div>

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="space-y-2">
          <PasswordInput
            label="Password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            error={errors.password?.message}
            {...register('password')}
          />
          <PasswordStrengthMeter password={passwordValue} />
        </div>

        <PasswordInput
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <div className="space-y-1">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-input-border accent-primary focus-visible:ring-2 focus-visible:ring-ring"
              {...register('acceptTerms')}
            />
            <span>
              I agree to FarmBridge&rsquo;s platform terms and acknowledge that my email must
              be verified before accessing marketplace features.
            </span>
          </label>
          {errors.acceptTerms?.message && (
            <p role="alert" className="text-xs text-error-fg">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={signupMutation.isPending}
        >
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
