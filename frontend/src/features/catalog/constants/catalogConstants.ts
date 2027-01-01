import type { ListingStatus, ProduceUnit, QualityGrade } from '../types/catalog.types'

export const PRODUCE_UNITS: { value: ProduceUnit; label: string }[] = [
  { value: 'kg', label: 'kg' },
  { value: 'quintal', label: 'Quintal (100 kg)' },
  { value: 'ton', label: 'Metric Ton' },
  { value: 'crate', label: 'Crate' },
  { value: 'bora', label: 'Bora / Sack' },
  { value: 'mutha', label: 'Mutha / Bundle' },
  { value: 'dozen', label: 'Dozen' },
  { value: 'liter', label: 'Liter' },
  { value: 'piece', label: 'Piece' },
]

export const DISCRETE_UNITS: ReadonlySet<ProduceUnit> = new Set([
  'crate',
  'bora',
  'mutha',
  'dozen',
  'piece',
])

export const QUALITY_GRADES: { value: QualityGrade; label: string }[] = [
  { value: '', label: 'Not specified' },
  { value: 'grade_a', label: 'Grade A / Premium' },
  { value: 'standard', label: 'Standard' },
  { value: 'economy', label: 'Economy / Mixed' },
]

export const LISTING_STATUS_OPTIONS: { value: ListingStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'sold_out', label: 'Sold out' },
  { value: 'archived', label: 'Archived' },
]

export const LISTING_STATUS_BADGE: Record<
  ListingStatus,
  { variant: 'default' | 'success' | 'warning' | 'error' | 'info'; label: string }
> = {
  draft: { variant: 'default', label: 'Draft' },
  active: { variant: 'success', label: 'Active' },
  paused: { variant: 'warning', label: 'Paused' },
  sold_out: { variant: 'error', label: 'Sold out' },
  archived: { variant: 'default', label: 'Archived' },
}

export const MAX_LISTING_PHOTOS = 5
export const MAX_LISTING_PHOTO_BYTES = 5 * 1024 * 1024

export function formatNpr(value: string | number): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return `NPR ${value}`
  return `NPR ${num.toLocaleString('en-NP', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatQty(value: string | number): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value)
  return num.toLocaleString('en-NP', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function formatHarvestFreshness(harvestDate: string): string {
  const [year, month, day] = harvestDate.split('-').map(Number)
  if (!year || !month || !day) return harvestDate
  const harvested = new Date(year, month - 1, day)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.round((today.getTime() - harvested.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return 'Harvested today'
  if (diffDays === 1) return 'Harvested yesterday'
  if (diffDays <= 7) return `Harvested ${diffDays}d ago`
  return `Harvested ${harvestDate}`
}

export function todayLocalIsoDate(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
