import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ApiError } from '@/api/client'
import { AuthGate } from '@/app/AuthGate'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Cada consulta al backend puede generar un snapshot y gastar cuota de ML:
      // nada de refetch automático al volver a la pestaña.
      refetchOnWindowFocus: false,
      staleTime: 5 * 60_000,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
})

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>{children}</AuthGate>
    </QueryClientProvider>
  )
}
