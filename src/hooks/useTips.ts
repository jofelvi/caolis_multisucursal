import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';

export interface Tip {
  id: string;
  orderId: string;
  waiterId: string;
  waiterName: string;
  amount: number;
  percentage: number;
  createdAt: Date;
  updatedAt?: Date;
}

export const tipKeys = {
  all: ['tips'] as const,
  lists: () => [...tipKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) => [...tipKeys.lists(), filters] as const,
  details: () => [...tipKeys.all, 'detail'] as const,
  detail: (id: string) => [...tipKeys.details(), id] as const,
  byWaiter: (waiterId: string) => [...tipKeys.all, 'waiter', waiterId] as const,
};

export function useTips(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: tipKeys.list(filters),
    queryFn: () => api.get<Tip[]>('/api/tips', filters as any),
  });
}

export function useTipsByWaiter(waiterId: string) {
  return useQuery({
    queryKey: tipKeys.byWaiter(waiterId),
    queryFn: () => api.get<Tip[]>('/api/tips', { waiterId }),
    enabled: !!waiterId,
  });
}

export function useTip(id: string) {
  return useQuery({
    queryKey: tipKeys.detail(id),
    queryFn: () => api.get<Tip>(`/api/tips/${id}`),
    enabled: !!id,
  });
}

export function useCreateTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Tip>) => api.post<Tip>('/api/tips', data),
    onSuccess: (_, data) => {
      qc.invalidateQueries({ queryKey: tipKeys.lists() });
      if (data.waiterId) {
        qc.invalidateQueries({ queryKey: tipKeys.byWaiter(data.waiterId) });
      }
    },
  });
}

export function useUpdateTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Tip> }) =>
      api.patch<Tip>(`/api/tips/${id}`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: tipKeys.lists() });
      qc.invalidateQueries({ queryKey: tipKeys.detail(id) });
    },
  });
}

export function useDeleteTip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/tips/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: tipKeys.lists() });
    },
  });
}
