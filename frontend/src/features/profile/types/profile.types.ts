export type GenderValue = '' | 'male' | 'female' | 'non_binary' | 'prefer_not_to_say'
export type PreferredLanguageValue = 'en' | 'ne'
export type NepalProvinceValue =
  | ''
  | 'koshi'
  | 'madhesh'
  | 'bagmati'
  | 'gandaki'
  | 'lumbini'
  | 'karnali'
  | 'sudurpashchim'

export interface ProfileData {
  display_name: string
  bio: string
  avatar_url: string | null
  phone_number: string
  date_of_birth: string | null
  gender: GenderValue
  country: string
  preferred_language: PreferredLanguageValue
  timezone: string
  province: NepalProvinceValue
  district: string
  municipality: string
  updated_at: string
}

export interface AccountProfile {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  account_status: 'active' | 'suspended' | 'deactivated'
  is_email_verified: boolean
  date_joined: string
  last_login: string | null
  profile: ProfileData
}

export interface AccountProfileUpdatePayload {
  first_name?: string
  last_name?: string
  display_name?: string
  bio?: string
  phone_number?: string | null
  date_of_birth?: string | null
  gender?: GenderValue
  country?: string
  preferred_language?: PreferredLanguageValue
  timezone?: string
  province?: NepalProvinceValue
  district?: string
  municipality?: string
}
