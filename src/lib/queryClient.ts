import { QueryClient } from '@tanstack/react-query'

/** Shared defaults: reuse warm cache on navigation; live floor pages can override with shorter staleTime / polling. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      refetchOnMount: 'always',
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
})
