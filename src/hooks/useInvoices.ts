import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { Invoice } from '@/modelTypes/invoice';

export const invoiceKeys = {
  all: ['invoices'] as const,
  lists: () => [...invoiceKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) => [...invoiceKeys.lists(), filters] as const,
  details: () => [...invoiceKeys.all, 'detail'] as const,
  detail: (id: string) => [...invoiceKeys.details(), id] as const,
  byNumber: (number: string) => [...invoiceKeys.all, 'number', number] as const,
  byOrder: (orderId: string) => [...invoiceKeys.all, 'order', orderId] as const,
};

export function useInvoices(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: invoiceKeys.list(filters),
    queryFn: () => api.get<Invoice[]>('/api/invoices', filters as any),
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: invoiceKeys.detail(id),
    queryFn: () => api.get<Invoice>(`/api/invoices/${id}`),
    enabled: !!id,
  });
}

export function useInvoiceByNumber(number: string) {
  return useQuery({
    queryKey: invoiceKeys.byNumber(number),
    queryFn: () => api.get<Invoice>(`/api/public/orders/${number}`),
    enabled: !!number,
  });
}

export function useInvoiceByOrder(orderId: string) {
  return useQuery({
    queryKey: invoiceKeys.byOrder(orderId),
    queryFn: () => api.get<Invoice>('/api/invoices', { orderId }),
    enabled: !!orderId,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Invoice>) => api.post<Invoice>('/api/invoices', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: invoiceKeys.lists() });
    },
  });
}

export function useUpdateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Invoice> }) =>
      api.patch<Invoice>(`/api/invoices/${id}`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: invoiceKeys.lists() });
      qc.invalidateQueries({ queryKey: invoiceKeys.detail(id) });
    },
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/invoices/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: invoiceKeys.lists() });
    },
  });
}
