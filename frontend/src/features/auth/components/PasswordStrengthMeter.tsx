import { Check, X } from 'lucide-react'
import { evaluatePasswordStrength } from '../schemas/authSchemas'

export interface PasswordStrengthMeterProps {
  password: string
}

const barColors = [
  'bg-error',
  'bg-error',
  'bg-warning',
  'bg-success',
  'bg-primary',
]

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  if (!password) return null
  const { score, label, checks } = evaluatePasswordStrength(password)
  const items = [
    { ok: checks.length, text: '8+ characters' },
    { ok: checks.mixedCase, text: 'Upper & lowercase' },
    { ok: checks.number, text: 'Number' },
    { ok: checks.symbol, text: 'Symbol' },
  ]

  return (
    <div className="space-y-2 rounded-lg border border-border-subtle bg-surface-secondary px-3 py-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Password strength</span>
        <span className="font-medium text-foreground">{label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={`h-1.5 rounded-full transition-colors ${
              level <= score ? barColors[score] : 'bg-border'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
        {items.map((item) => (
          <li
            key={item.text}
            className={`flex items-center gap-1.5 ${
              item.ok ? 'text-success-fg' : 'text-muted-foreground'
            }`}
          >
            {item.ok ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <X className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            )}
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  )
}
