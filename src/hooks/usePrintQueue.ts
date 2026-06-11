import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';

export interface PrintJobItem {
  productId: string;
  name: string;
  qty: number;
  station?: string;
  notes?: string;
}

export interface PrintJob {
  id: string;
  orderId: string;
  orderNumber: string;
  type: 'comanda' | 'precuenta' | 'receipt' | 'reprint';
  items: PrintJobItem[];
  station?: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  errorMessage?: string;
  userId?: string;
  waiterId?: string;
  waiterName?: string;
  tableId?: string;
  tableName?: string;
  sector?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const printQueueKeys = {
  all: ['printQueue'] as const,
  lists: () => [...printQueueKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) =>
    [...printQueueKeys.lists(), filters] as const,
  pending: () => [...printQueueKeys.all, 'pending'] as const,
  details: () => [...printQueueKeys.all, 'detail'] as const,
  detail: (id: string) => [...printQueueKeys.details(), id] as const,
};

export function usePrintQueue(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: printQueueKeys.list(filters),
    queryFn: () => api.get<PrintJob[]>('/api/print-queue', filters as any),
  });
}

export function usePendingPrintJobs() {
  return useQuery({
    queryKey: printQueueKeys.pending(),
    queryFn: () => api.get<PrintJob[]>('/api/print-queue/pending', {}),
    refetchInterval: 5000,
  });
}

export function usePrintJob(id: string) {
  return useQuery({
    queryKey: printQueueKeys.detail(id),
    queryFn: () => api.get<PrintJob>(`/api/print-queue/${id}`),
    enabled: !!id,
  });
}

export function useCreatePrintJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<PrintJob>) =>
      api.post<PrintJob>('/api/print-queue', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: printQueueKeys.lists() });
      qc.invalidateQueries({ queryKey: printQueueKeys.pending() });
    },
  });
}

export function useUpdatePrintJobStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      errorMessage,
    }: {
      id: string;
      status: string;
      errorMessage?: string;
    }) =>
      api.patch(`/api/print-queue/${id}/status`, {
        status,
        errorMessage,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: printQueueKeys.lists() });
      qc.invalidateQueries({ queryKey: printQueueKeys.pending() });
    },
  });
}
