import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react'

type AlertVariant = 'success' | 'error' | 'warning' | 'info'

export interface AlertProps {
  variant?: AlertVariant
  title?: string
  children: ReactNode
  className?: string
}

const config: Record<AlertVariant, { classes: string; Icon: typeof Info }> = {
  success: {
    classes: 'border-success/25 bg-success-bg text-success-fg',
    Icon: CheckCircle2,
  },
  error: {
    classes: 'border-error/25 bg-error-bg text-error-fg',
    Icon: AlertCircle,
  },
  warning: {
    classes: 'border-warning/25 bg-warning-bg text-warning-fg',
    Icon: AlertTriangle,
  },
  info: {
    classes: 'border-info/25 bg-info-bg text-info-fg',
    Icon: Info,
  },
}

export function Alert({ variant = 'info', title, children, className = '' }: AlertProps) {
  const { classes, Icon } = config[variant]
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${classes} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="leading-relaxed">{children}</div>
      </div>
    </div>
  )
}
