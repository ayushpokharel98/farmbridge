import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { AuthLayout } from '../../../components/shared/AuthLayout'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { useConfirmEmailVerification, useEmailVerificationInfo } from '../hooks/useAuth'

export function VerifyEmailConfirmPage() {
  const { key = '' } = useParams<{ key: string }>()
  const decodedKey = decodeURIComponent(key)
  const infoQuery = useEmailVerificationInfo(decodedKey)
  const confirmMutation = useConfirmEmailVerification()
  const [status, setStatus] = useState<'idle' | 'confirmed' | 'error'>('idle')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const confirmedEmail = infoQuery.data?.email
  const hasTriggeredRef = useRef(false)

  useEffect(() => {
    if (!infoQuery.isSuccess || hasTriggeredRef.current) return
    hasTriggeredRef.current = true
    confirmMutation
      .mutateAsync(decodedKey)
      .then((sessionState) => {
        setIsAuthenticated(Boolean(sessionState?.isAuthenticated))
        setStatus('confirmed')
      })
      .catch((error) => {
        setErrorMessage(normalizeApiError(error).message)
        setStatus('error')
      })
  }, [infoQuery.isSuccess, decodedKey, confirmMutation])

  const isLoading = infoQuery.isLoading || (infoQuery.isSuccess && status === 'idle')
  const isError = infoQuery.isError || status === 'error'
  const displayError =
    errorMessage ??
    (infoQuery.error
      ? normalizeApiError(infoQuery.error).message
      : 'This verification link is invalid or has expired.')

  return (
    <AuthLayout
      title={
        isLoading
          ? 'Verifying your email…'
          : status === 'confirmed'
            ? 'Email verified'
            : 'Verification failed'
      }
      subtitle={
        isLoading
          ? 'Please wait a moment while we confirm your address.'
          : status === 'confirmed'
            ? 'Your FarmBridge email address is now confirmed.'
            : 'We could not verify this link.'
      }
    >
      <div className="space-y-5 text-center">
        {isLoading && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Confirming verification token…</p>
          </div>
        )}

        {status === 'confirmed' && (
          <>
            <div className="flex justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success-bg text-success-fg">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {confirmedEmail ? (
                <>
                  <strong>{confirmedEmail}</strong> has been verified.{' '}
                  {isAuthenticated
                    ? 'You can now continue to your account.'
                    : 'You can now sign in and complete your profile.'}
                </>
              ) : isAuthenticated ? (
                'Your email address has been verified. You can now continue to your account.'
              ) : (
                'Your email address has been verified. You can now sign in to FarmBridge.'
              )}
            </p>
            <Link to={isAuthenticated ? '/account' : '/login'} className="block">
              <Button size="lg" className="w-full">
                {isAuthenticated ? 'Continue to your account' : 'Continue to sign in'}
              </Button>
            </Link>
          </>
        )}

        {isError && !isLoading && (
          <>
            <div className="flex justify-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-error-bg text-error-fg">
                <XCircle className="h-7 w-7" aria-hidden="true" />
              </div>
            </div>
            <Alert variant="error" className="text-left">
              {displayError}
            </Alert>
            <p className="text-sm text-muted-foreground">
              Links expire after 24 hours and can only be used once. If you requested a
              newer email, use the latest link in your inbox.
            </p>
            <div className="flex flex-col gap-2">
              <Link to="/verify-email">
                <Button className="w-full">Request a new verification link</Button>
              </Link>
              <Link to="/login">
                <Button variant="outline" className="w-full">
                  Back to sign in
                </Button>
              </Link>
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
