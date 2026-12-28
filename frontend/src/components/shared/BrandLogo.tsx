import { Sprout } from 'lucide-react'

export interface BrandLogoProps {
  compact?: boolean
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <Sprout className="h-5 w-5" aria-hidden="true" />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-lg font-bold tracking-tight text-foreground">
            Farm<span className="text-primary">Bridge</span>
          </span>
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Nepal B2B Agri
          </span>
        </span>
      )}
    </span>
  )
}
