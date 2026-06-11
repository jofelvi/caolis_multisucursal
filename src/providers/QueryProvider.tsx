'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useState, type ReactNode } from 'react';
import { ApiError } from '@/services/api/apiClient';

export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000, // 5 minutes — products/categories/tables rarely change mid-session
            gcTime: 10 * 60 * 1000, // 10 minutes
            // Retry policy defensiva: en errores 4xx no recuperables (auth/forbidden/notfound)
            // no reintentamos. En 429 (rate-limit nginx) no reintentamos para no amplificar.
            // Para timeouts y 5xx, max 2 retries con backoff exponencial.
            retry: (failureCount, error) => {
              if (error instanceof ApiError) {
                if ([401, 403, 404, 429].includes(error.status)) return false;
              }
              return failureCount < 2;
            },
            // Backoff exponencial: 1s, 2s, 4s (cap 8s). Evita amplificar problemas
            // del backend cuando responde lento.
            retryDelay: (attemptIndex) =>
              Math.min(1000 * Math.pow(2, attemptIndex), 8000),
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
