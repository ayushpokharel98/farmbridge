import { useState } from 'react'
import { Loader2, Mail, Shield, UserCheck } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { Badge, Card } from '../../../components/ui/Primitives'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { useProfile } from '../hooks/useProfile'
import { AvatarUploader } from '../components/AvatarUploader'
import { ProfileForm } from '../components/ProfileForm'
import { EmailManagementSection } from '../components/EmailManagementSection'
import { ChangePasswordSection } from '../components/ChangePasswordSection'

type AccountTab = 'profile' | 'emails' | 'security'

const tabs: Array<{ id: AccountTab; label: string; Icon: typeof UserCheck }> = [
  { id: 'profile', label: 'Profile', Icon: UserCheck },
  { id: 'emails', label: 'Email addresses', Icon: Mail },
  { id: 'security', label: 'Security', Icon: Shield },
]

export function AccountPage() {
  const [activeTab, setActiveTab] = useState<AccountTab>('profile')
  const profileQuery = useProfile()

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Account settings
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage your personal profile, verified email addresses, and account security.
          </p>
        </div>

        {profileQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : profileQuery.isError || !profileQuery.data ? (
          <Alert variant="error">
            {normalizeApiError(profileQuery.error).message}
          </Alert>
        ) : (
          <>
            <Card className="p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">
                    {profileQuery.data.profile.display_name || profileQuery.data.full_name}
                  </h2>
                  <p className="text-sm text-muted-foreground">{profileQuery.data.email}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge
                    variant={profileQuery.data.is_email_verified ? 'success' : 'warning'}
                  >
                    {profileQuery.data.is_email_verified
                      ? 'Email verified'
                      : 'Verification pending'}
                  </Badge>
                  <Badge variant="default">
                    {profileQuery.data.account_status}
                  </Badge>
                </div>
              </div>
            </Card>

            <div
              role="tablist"
              aria-label="Account sections"
              className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface-secondary p-1"
            >
              {tabs.map(({ id, label, Icon }) => {
                const isSelected = activeTab === id
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(id)}
                    className={[
                      'inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    ].join(' ')}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </button>
                )
              })}
            </div>

            <Card className="p-6">
              {activeTab === 'profile' && (
                <div className="space-y-6">
                  <div className="border-b border-divider pb-6">
                    <AvatarUploader
                      avatarUrl={profileQuery.data.profile.avatar_url}
                      displayName={
                        profileQuery.data.profile.display_name || profileQuery.data.full_name
                      }
                    />
                  </div>
                  <ProfileForm account={profileQuery.data} />
                </div>
              )}

              {activeTab === 'emails' && <EmailManagementSection />}

              {activeTab === 'security' && <ChangePasswordSection />}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  )
}
