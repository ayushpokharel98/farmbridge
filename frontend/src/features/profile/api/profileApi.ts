import { apiRequest } from '../../../lib/http/client'
import type {
  AccountProfile,
  AccountProfileUpdatePayload,
  ProfileData,
} from '../types/profile.types'

export async function getMe(): Promise<AccountProfile> {
  return apiRequest<AccountProfile>({
    method: 'GET',
    url: '/users/me/',
  })
}

export async function updateMe(
  payload: AccountProfileUpdatePayload,
): Promise<AccountProfile> {
  return apiRequest<AccountProfile>({
    method: 'PATCH',
    url: '/users/me/',
    data: payload,
  })
}

export async function uploadAvatar(file: File): Promise<ProfileData> {
  const formData = new FormData()
  formData.append('avatar', file)
  return apiRequest<ProfileData>({
    method: 'PATCH',
    url: '/users/me/avatar/',
    data: formData,
    headers: { 'Content-Type': undefined },
  })
}

export async function deleteAvatar(): Promise<ProfileData> {
  return apiRequest<ProfileData>({
    method: 'DELETE',
    url: '/users/me/avatar/',
  })
}
