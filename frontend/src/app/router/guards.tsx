import { type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Loader2 } from 'lucide-react'
import { useSession } from '../../features/auth/hooks/useAuth'

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Loading FarmBridge…</p>
      </div>
    </div>
  )
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { data: session, isLoading } = useSession()
  const location = useLocation()

  if (isLoading) {
    return <FullPageLoader />
  }

  if (!session?.isAuthenticated) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }

  return <>{children}</>
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { data: session, isLoading } = useSession()

  if (isLoading) {
    return <FullPageLoader />
  }

  if (session?.isAuthenticated) {
    return <Navigate to="/workspaces" replace />
  }

  return <>{children}</>
}

export function HomeRedirect() {
  const { data: session, isLoading } = useSession()

  if (isLoading) {
    return <FullPageLoader />
  }

  return <Navigate to={session?.isAuthenticated ? '/workspaces' : '/marketplace'} replace />
}
