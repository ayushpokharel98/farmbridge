import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ShieldCheck, MapPin, Users } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { ThemeToggle } from './ThemeToggle'

export interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-12">
        {/* Left editorial panel (desktop) */}
        <aside className="hidden flex-col justify-between border-r border-divider bg-surface-secondary p-10 lg:col-span-5 lg:flex">
          <Link to="/" className="w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">
            <BrandLogo />
          </Link>

          <div className="space-y-6">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Pokhara &middot; Gandaki Province
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-foreground">
                One trusted account for Nepal&rsquo;s agricultural trade.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Connect directly with farmers, input suppliers, wholesalers, retailers,
                and logistics partners from a single verified identity.
              </p>
            </div>

            <ul className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>Verified email identity with RS256 session security and step-up reauthentication.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>Built for multi-role participation across farms, businesses, and cooperatives.</span>
              </li>
            </ul>
          </div>

          <p className="text-xs text-muted-foreground">
            &copy; {new Date().getFullYear()} FarmBridge Nepal. All rights reserved.
          </p>
        </aside>

        {/* Right form column */}
        <main className="flex flex-col lg:col-span-7">
          <header className="flex items-center justify-between px-6 py-5 lg:justify-end">
            <Link to="/" className="lg:hidden">
              <BrandLogo />
            </Link>
            <ThemeToggle />
          </header>

          <div className="flex flex-1 items-center justify-center px-6 pb-12 pt-2">
            <div className="w-full max-w-md space-y-6">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  {title}
                </h1>
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-card)] sm:p-7">
                {children}
              </div>

              {footer && (
                <div className="text-center text-sm text-muted-foreground">
                  {footer}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
