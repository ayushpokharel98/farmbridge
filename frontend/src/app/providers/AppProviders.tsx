import { type ReactNode, useEffect } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '../query-client'
import { authKeys } from '../../features/auth/hooks/useAuth'
import { subscribeToSessionExpired } from '../../lib/http/tokenStorage'

export interface AppProvidersProps {
  children: ReactNode
}

export function AppProviders({ children }: AppProvidersProps) {
  useEffect(() => {
    return subscribeToSessionExpired(() => {
      queryClient.setQueryData(authKeys.session, {
        isAuthenticated: false,
        user: null,
        flows: [],
      })
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'auth',
      })
    })
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}
