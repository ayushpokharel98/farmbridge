import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteAvatar, getMe, updateMe, uploadAvatar } from '../api/profileApi'
import { authKeys } from '../../auth/hooks/useAuth'
import type { AccountProfile } from '../types/profile.types'

export const profileKeys = {
  me: ['profile', 'me'] as const,
}

export function useProfile() {
  return useQuery({
    queryKey: profileKeys.me,
    queryFn: getMe,
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateMe,
    onSuccess: (updated) => {
      queryClient.setQueryData(profileKeys.me, updated)
      void queryClient.invalidateQueries({ queryKey: authKeys.session })
    },
  })
}

export function useUploadAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: uploadAvatar,
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData<AccountProfile | undefined>(profileKeys.me, (prev) =>
        prev ? { ...prev, profile: updatedProfile } : prev,
      )
    },
  })
}

export function useDeleteAvatar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteAvatar,
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData<AccountProfile | undefined>(profileKeys.me, (prev) =>
        prev ? { ...prev, profile: updatedProfile } : prev,
      )
    },
  })
}
