import { useEffect, useState } from 'react'
import { Button } from '../../../components/ui/Button'

export interface ResendCooldownButtonProps {
  onResend: () => Promise<void>
  initialCooldownSeconds?: number
  cooldownSeconds?: number
  isLoading?: boolean
  label?: string
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost'
  className?: string
}

export function ResendCooldownButton({
  onResend,
  initialCooldownSeconds = 0,
  cooldownSeconds = 60,
  isLoading = false,
  label = 'Resend verification email',
  variant = 'outline',
  className = '',
}: ResendCooldownButtonProps) {
  const [remaining, setRemaining] = useState(initialCooldownSeconds)

  useEffect(() => {
    if (remaining <= 0) return
    const timer = window.setInterval(() => {
      setRemaining((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [remaining])

  const handleClick = async () => {
    if (remaining > 0 || isLoading) return
    await onResend()
    setRemaining(cooldownSeconds)
  }

  return (
    <Button
      variant={variant}
      isLoading={isLoading}
      disabled={remaining > 0}
      onClick={handleClick}
      className={className}
    >
      {remaining > 0 ? `Resend available in ${remaining}s` : label}
    </Button>
  )
}
