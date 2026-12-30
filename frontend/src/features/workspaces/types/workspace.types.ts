import type { NepalProvinceValue } from '../../profile/types/profile.types'

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected'
export type WorkspaceRole = 'owner' | 'manager' | 'member'
export type InvitableRole = 'manager' | 'member'
export type WorkspaceKind = 'farm' | 'business'
export type BusinessTypeValue =
  | 'wholesaler'
  | 'retailer'
  | 'restaurant'
  | 'hotel'
  | 'cooperative'
  | 'food_processor'
  | 'other'

export type VerificationDocumentTypeValue =
  | 'citizenship_front'
  | 'citizenship_back'
  | 'business_registration'
  | 'pan_certificate'
  | 'farm_photo'
  | 'other'

export interface PublicFarm {
  id: string
  name: string
  slug: string
  description: string
  province: NepalProvinceValue
  province_display: string
  district: string
  municipality: string
  ward: number | null
  landmark: string
  latitude: number | null
  longitude: number | null
  is_approximate_location: boolean
  show_exact_location: boolean
  farm_size_label: string
  primary_focus: string
  logo_url: string | null
  cover_url: string | null
  verification_status: VerificationStatus
  is_verified: boolean
  verified_at: string | null
  distance_km: number | null
  contact_phone?: string
  created_at: string
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface FarmWorkspace {
  id: string
  name: string
  slug: string
  description: string
  contact_phone: string
  province: NepalProvinceValue
  province_display: string
  district: string
  municipality: string
  ward: number | null
  landmark: string
  latitude: number
  longitude: number
  show_exact_location: boolean
  farm_size_label: string
  primary_focus: string
  logo_url: string | null
  cover_url: string | null
  verification_status: VerificationStatus
  is_verified: boolean
  verified_at: string | null
  verification_rejection_reason: string
  is_active: boolean
  my_role: WorkspaceRole
  created_at: string
  updated_at: string
}

export interface BusinessBuyerWorkspace {
  id: string
  name: string
  slug: string
  description: string
  business_type: BusinessTypeValue
  business_type_display: string
  registration_number: string
  contact_phone: string
  province: NepalProvinceValue
  province_display: string
  district: string
  municipality: string
  ward: number | null
  landmark: string
  latitude: number
  longitude: number
  logo_url: string | null
  verification_status: VerificationStatus
  is_verified: boolean
  verified_at: string | null
  verification_rejection_reason: string
  is_active: boolean
  my_role: WorkspaceRole
  created_at: string
  updated_at: string
}

export interface IndividualBuyerProfile {
  id: string
  province: NepalProvinceValue
  province_display: string
  district: string
  municipality: string
  ward: number | null
  landmark: string
  latitude: number
  longitude: number
  contact_phone: string
  delivery_notes: string
  created_at: string
  updated_at: string
}

export interface PendingInvitation {
  id: string
  workspace_type: WorkspaceKind
  workspace_name: string
  email: string
  role: InvitableRole
  role_display: string
  inviter_name: string
  status: string
  expires_at: string
  created_at: string
}

export interface WorkspacesSummary {
  farms: FarmWorkspace[]
  businesses: BusinessBuyerWorkspace[]
  individual_buyer: IndividualBuyerProfile | null
  pending_invitations: PendingInvitation[]
  can_create_farm: boolean
  can_create_business: boolean
}

export interface WorkspaceMember {
  id: string
  user_id: string
  email: string
  full_name: string
  role: WorkspaceRole
  role_display: string
  created_at: string
}

export interface WorkspaceInvitation {
  id: string
  email: string
  role: InvitableRole
  role_display: string
  status: 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired'
  invited_by_name: string
  is_actionable: boolean
  expires_at: string
  responded_at: string | null
  created_at: string
}

export interface PublicInvitationPreview {
  id: string
  workspace_name: string
  workspace_type: WorkspaceKind
  inviter_name: string
  masked_email: string
  role: InvitableRole
  role_display: string
  status: 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired'
  is_actionable: boolean
  expires_at: string
}

export interface VerificationDocument {
  id: string
  document_type: VerificationDocumentTypeValue
  document_type_display: string
  caption: string
  preview_url: string | null
  status: 'pending' | 'approved' | 'rejected'
  status_display: string
  rejection_reason: string
  reviewed_at: string | null
  created_at: string
}
