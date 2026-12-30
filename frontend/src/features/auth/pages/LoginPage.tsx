import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Input } from '../../../components/ui/Input'
import { PasswordInput } from '../../../components/ui/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError } from '../../../lib/http/errors'
import { loginSchema, type LoginFormValues } from '../schemas/authSchemas'
import { useLogin } from '../hooks/useAuth'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const loginMutation = useLogin()
  const [formError, setFormError] = useState<string | null>(null)
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null)

  const sessionExpired = searchParams.get('expired') === '1'
  const resetSuccess = searchParams.get('reset') === '1'
  const nextPath = searchParams.get('next') || '/workspaces'

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null)
    setNeedsVerificationEmail(null)

    const normalizedEmail = values.email.trim().toLowerCase()
    try {
      const session = await loginMutation.mutateAsync({
        email: normalizedEmail,
        password: values.password,
        rememberMe: values.rememberMe,
      })

      if (!session.isAuthenticated) {
        if (session.flows.some((f) => f.id === 'verify_email' && f.is_pending)) {
          setNeedsVerificationEmail(normalizedEmail)
          return
        }
        setFormError('Unable to complete sign-in. Please verify your account status.')
        return
      }

      const safeNext = nextPath.startsWith('/') ? nextPath : '/workspaces'
      navigate(safeNext, { replace: true })
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fieldErrors.email) {
          setError('email', { message: error.fieldErrors.email })
        }
        if (error.fieldErrors.password) {
          setError('password', { message: error.fieldErrors.password })
        }
        if (!error.fieldErrors.email && !error.fieldErrors.password) {
          setFormError(error.message)
        }
      } else {
        setFormError('Unable to sign in right now. Please try again.')
      }
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to manage your FarmBridge account."
      footer={
        <>
          New to FarmBridge?{' '}
          <Link to="/signup" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {sessionExpired && (
          <Alert variant="warning">
            Your session has expired. Please sign in again to continue.
          </Alert>
        )}

        {resetSuccess && (
          <Alert variant="success">
            Your password has been reset. You can now sign in with your new password.
          </Alert>
        )}

        {needsVerificationEmail && (
          <Alert variant="warning" title="Email verification required">
            <p>
              Please verify <strong>{needsVerificationEmail}</strong> before signing in.
            </p>
            <Link
              to="/verify-email"
              state={{ email: needsVerificationEmail }}
              className="mt-1.5 inline-block font-semibold underline"
            >
              Resend verification email
            </Link>
          </Alert>
        )}

        {formError && <Alert variant="error">{formError}</Alert>}

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="space-y-1">
          <div className="flex items-center justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            error={errors.password?.message}
            {...register('password')}
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-input-border accent-primary focus-visible:ring-2 focus-visible:ring-ring"
            {...register('rememberMe')}
          />
          <span>Keep me signed in on this device</span>
        </label>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          isLoading={loginMutation.isPending}
        >
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
