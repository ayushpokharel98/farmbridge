import type { VerificationStatus } from '../../workspaces/types/workspace.types'

export type ProduceUnit =
  | 'kg'
  | 'quintal'
  | 'ton'
  | 'crate'
  | 'bora'
  | 'mutha'
  | 'dozen'
  | 'liter'
  | 'piece'

export type QualityGrade = '' | 'grade_a' | 'standard' | 'economy'

export type ListingStatus = 'draft' | 'active' | 'paused' | 'sold_out' | 'archived'

export interface CategoryCropItem {
  id: string
  slug: string
  name_en: string
  name_ne: string
  display_name: string
  default_unit: ProduceUnit
  default_unit_display: string
  is_other: boolean
}

export interface Category {
  id: string
  slug: string
  name_en: string
  name_ne: string
  display_name: string
  icon_name: string
  sort_order: number
  crops: CategoryCropItem[]
}

export interface Crop extends CategoryCropItem {
  category_id: string
  category_slug: string
  category_name_en: string
  category_name_ne: string
}

export interface ListingPhoto {
  id: string
  url: string | null
  caption: string
  sort_order: number
  is_primary: boolean
  created_at: string
}

export interface ListingFarmSummary {
  id: string
  name: string
  slug: string
  province: string
  province_display: string
  district: string
  municipality: string
  ward: number | null
  landmark: string
  latitude: number | null
  longitude: number | null
  is_approximate_location: boolean
  show_exact_location: boolean
  logo_url: string | null
  verification_status: VerificationStatus
  is_verified: boolean
  contact_phone?: string
}

export interface PublicListing {
  id: string
  display_title: string
  variety_title: string
  crop: Crop
  unit: ProduceUnit
  unit_display: string
  price_per_unit: string
  is_negotiable: boolean
  available_quantity: string
  min_order_quantity: string
  harvest_date: string
  quality_grade: QualityGrade
  quality_grade_display: string
  is_organic: boolean
  status: ListingStatus
  status_display: string
  published_at: string | null
  distance_km: number | null
  primary_photo_url: string | null
  photo_count: number
  farm: ListingFarmSummary
  created_at: string
}

export interface PublicListingDetail extends PublicListing {
  description: string
  packaging_note: string
  photos: ListingPhoto[]
  updated_at: string
}

export interface ManageListing {
  id: string
  farm_id: string
  farm_slug: string
  farm_name: string
  display_title: string
  variety_title: string
  description: string
  crop: Crop
  unit: ProduceUnit
  unit_display: string
  price_per_unit: string
  is_negotiable: boolean
  available_quantity: string
  min_order_quantity: string
  harvest_date: string
  quality_grade: QualityGrade
  quality_grade_display: string
  is_organic: boolean
  packaging_note: string
  status: ListingStatus
  status_display: string
  published_at: string | null
  primary_photo_url: string | null
  photos: ListingPhoto[]
  created_at: string
  updated_at: string
}
