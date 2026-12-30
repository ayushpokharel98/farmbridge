import { BadgeCheck, Clock, ShieldAlert, ShieldOff } from 'lucide-react'
import { Badge } from '../../../components/ui/Primitives'
import type { VerificationStatus, WorkspaceKind } from '../types/workspace.types'

export interface VerificationBadgeProps {
  status: VerificationStatus
  kind?: WorkspaceKind
  compact?: boolean
}

export function VerificationBadge({ status, kind = 'farm', compact = false }: VerificationBadgeProps) {
  const label = kind === 'farm' ? 'Verified Farm' : 'Verified Business'

  if (status === 'verified') {
    return (
      <Badge variant="success" className="gap-1">
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
        {compact ? 'Verified' : label}
      </Badge>
    )
  }
  if (status === 'pending') {
    return (
      <Badge variant="warning" className="gap-1">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Pending review
      </Badge>
    )
  }
  if (status === 'rejected') {
    return (
      <Badge variant="error" className="gap-1">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        Needs update
      </Badge>
    )
  }
  return (
    <Badge variant="default" className="gap-1">
      <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
      Unverified
    </Badge>
  )
}
