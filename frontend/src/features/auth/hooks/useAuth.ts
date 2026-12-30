import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import {
  addEmailAddress,
  bootstrapSession,
  changePassword,
  confirmEmailVerification,
  confirmPasswordReset,
  deleteEmailAddress,
  getEmailVerificationInfo,
  listEmailAddresses,
  login,
  logout,
  markEmailAddressPrimary,
  reauthenticate,
  requestAccountEmailVerification,
  requestPasswordReset,
  resendVerificationEmail,
  signup,
  validatePasswordResetKey,
} from '../api/authApi'
import { hasStoredSession } from '../../../lib/http/tokenStorage'

export const authKeys = {
  session: ['auth', 'session'] as const,
  emails: ['auth', 'emails'] as const,
  verifyEmail: (key: string) => ['auth', 'verify-email', key] as const,
  resetKey: (key: string) => ['auth', 'reset-key', key] as const,
}

export function useSession() {
  return useQuery({
    queryKey: authKeys.session,
    queryFn: bootstrapSession,
    staleTime: Infinity,
    gcTime: Infinity,
    enabled: true,
    initialData: hasStoredSession() ? undefined : { isAuthenticated: false, user: null, flows: [] },
  })
}

export function useSignup() {
  return useMutation({
    mutationFn: signup,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: login,
    onSuccess: (sessionState) => {
      if (sessionState.isAuthenticated) {
        queryClient.setQueryData(authKeys.session, sessionState)
        void queryClient.invalidateQueries({ queryKey: ['profile'] })
      }
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(authKeys.session, {
        isAuthenticated: false,
        user: null,
        flows: [],
      })
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      })
      navigate('/login', { replace: true })
    },
  })
}

export function useEmailVerificationInfo(key: string) {
  return useQuery({
    queryKey: authKeys.verifyEmail(key),
    queryFn: () => getEmailVerificationInfo(key),
    enabled: Boolean(key),
    retry: false,
    staleTime: 0,
  })
}

export function useConfirmEmailVerification() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: confirmEmailVerification,
    onSuccess: (sessionState) => {
      if (sessionState.isAuthenticated) {
        queryClient.setQueryData(authKeys.session, sessionState)
      }
    },
  })
}

export function useResendVerification() {
  return useMutation({
    mutationFn: resendVerificationEmail,
  })
}

export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: requestPasswordReset,
  })
}

export function useValidatePasswordResetKey(key: string) {
  return useQuery({
    queryKey: authKeys.resetKey(key),
    queryFn: () => validatePasswordResetKey(key),
    enabled: Boolean(key),
    retry: false,
    staleTime: 0,
  })
}

export function useConfirmPasswordReset() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: confirmPasswordReset,
    onSuccess: () => {
      queryClient.clear()
      queryClient.setQueryData(authKeys.session, {
        isAuthenticated: false,
        user: null,
        flows: [],
      })
    },
  })
}

export function useChangePassword() {
  return useMutation({
    mutationFn: changePassword,
  })
}

export function useReauthenticate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: reauthenticate,
    onSuccess: (sessionState) => {
      if (sessionState.isAuthenticated) {
        queryClient.setQueryData(authKeys.session, sessionState)
      }
    },
  })
}

export function useEmailAddresses() {
  return useQuery({
    queryKey: authKeys.emails,
    queryFn: listEmailAddresses,
  })
}

export function useAddEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: addEmailAddress,
    onSuccess: (emails) => {
      queryClient.setQueryData(authKeys.emails, emails)
    },
  })
}

export function useResendAccountEmail() {
  return useMutation({
    mutationFn: requestAccountEmailVerification,
  })
}

export function useMarkEmailPrimary() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: markEmailAddressPrimary,
    onSuccess: (emails) => {
      queryClient.setQueryData(authKeys.emails, emails)
      void queryClient.invalidateQueries({ queryKey: ['profile'] })
      void queryClient.invalidateQueries({ queryKey: authKeys.session })
    },
  })
}

export function useDeleteEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteEmailAddress,
    onSuccess: (emails) => {
      queryClient.setQueryData(authKeys.emails, emails)
    },
  })
}
