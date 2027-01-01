import { type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { Briefcase, LogOut, ShoppingBasket, Sprout, User } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'
import { Button } from '../ui/Button'
import { useLogout, useSession } from '../../features/auth/hooks/useAuth'

export interface AppShellProps {
  children: ReactNode
}

function navItemClass(isActive: boolean): string {
  return [
    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? 'bg-secondary text-secondary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  ].join(' ')
}

export function AppShell({ children }: AppShellProps) {
  const { data: session } = useSession()
  const logoutMutation = useLogout()
  const isAuthenticated = Boolean(session?.isAuthenticated && session?.user)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-divider bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link
              to={isAuthenticated ? '/workspaces' : '/marketplace'}
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BrandLogo />
            </Link>

            <nav className="hidden items-center gap-1 sm:flex" aria-label="Main navigation">
              <NavLink to="/marketplace" className={({ isActive }) => navItemClass(isActive)}>
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                Marketplace
              </NavLink>
              <NavLink to="/farms" className={({ isActive }) => navItemClass(isActive)}>
                <Sprout className="h-4 w-4" aria-hidden="true" />
                Farms
              </NavLink>
              {isAuthenticated && (
                <>
                  <NavLink
                    to="/workspaces"
                    className={({ isActive }) => navItemClass(isActive)}
                  >
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                    Workspaces
                  </NavLink>
                  <NavLink to="/account" className={({ isActive }) => navItemClass(isActive)}>
                    <User className="h-4 w-4" aria-hidden="true" />
                    Account
                  </NavLink>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {isAuthenticated ? (
              <Button
                variant="outline"
                size="sm"
                isLoading={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Create account</Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          className="flex items-center gap-1 overflow-x-auto border-t border-divider px-4 py-2 sm:hidden"
          aria-label="Mobile navigation"
        >
          <NavLink to="/marketplace" className={({ isActive }) => navItemClass(isActive)}>
            <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
            Marketplace
          </NavLink>
          <NavLink to="/farms" className={({ isActive }) => navItemClass(isActive)}>
            <Sprout className="h-4 w-4" aria-hidden="true" />
            Farms
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink to="/workspaces" className={({ isActive }) => navItemClass(isActive)}>
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                Workspaces
              </NavLink>
              <NavLink to="/account" className={({ isActive }) => navItemClass(isActive)}>
                <User className="h-4 w-4" aria-hidden="true" />
                Account
              </NavLink>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  )
}
