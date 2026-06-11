import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';

export const printLogKeys = {
  all: ['printLogs'] as const,
  list: (orderId?: string) => [...printLogKeys.all, 'list', orderId] as const,
};

export function usePrintLogs(orderId?: string) {
  return useQuery({
    queryKey: printLogKeys.list(orderId),
    queryFn: () =>
      api.get<unknown[]>('/api/print-logs', orderId ? { orderId } : undefined),
  });
}

export function useCreatePrintLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api.post('/api/print-logs', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: printLogKeys.all });
    },
  });
}
