import { type ReactNode } from 'react'
import { Link } from 'react-router'
import { LogOut, User } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'
import { Button } from '../ui/Button'
import { useLogout, useSession } from '../../features/auth/hooks/useAuth'

export interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const { data: session } = useSession()
  const logoutMutation = useLogout()
  const user = session?.user

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-divider bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/account" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
            <BrandLogo />
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Account navigation">
            {user && (
              <Link
                to="/account"
                className="hidden items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
              >
                <User className="h-4 w-4" aria-hidden="true" />
                <span className="max-w-[160px] truncate">{user.display || user.email}</span>
              </Link>
            )}
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              isLoading={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  )
}
