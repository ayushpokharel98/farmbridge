import type { AllauthFlow } from '../../../lib/http/errors'

export interface AllauthUser {
  id: string
  display: string
  email: string
  first_name: string
  last_name: string
  account_status: 'active' | 'suspended' | 'deactivated'
  is_email_verified: boolean
  has_usable_password: boolean
}

export interface EmailAddress {
  email: string
  primary: boolean
  verified: boolean
}

export interface SessionState {
  isAuthenticated: boolean
  user: AllauthUser | null
  flows: AllauthFlow[]
}

export interface AllauthMeta {
  is_authenticated?: boolean
  access_token?: string
  refresh_token?: string
  session_token?: string
}

export interface AllauthResponse<T = Record<string, unknown>> {
  status: number
  data: T
  meta: AllauthMeta
}

export interface AuthSessionData {
  user?: AllauthUser
  methods?: Array<{ method: string; at: number; email?: string }>
  flows?: AllauthFlow[]
}

export interface VerifyEmailInfo {
  email: string
  user: AllauthUser
}

export interface PasswordResetKeyInfo {
  user: AllauthUser
}
