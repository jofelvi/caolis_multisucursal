import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { DeliveryNote } from '@/modelTypes/deliveryNote';

const KEY = ['delivery-notes'];

export function useDeliveryNotes(storeId?: string) {
  return useQuery({
    queryKey: [...KEY, storeId],
    queryFn: () => api.get<DeliveryNote[]>('/api/delivery-notes', storeId ? { storeId } : undefined),
  });
}

export function useDeliveryNote(id: string) {
  return useQuery({
    queryKey: [...KEY, id],
    queryFn: () => api.get<DeliveryNote>(`/api/delivery-notes/${id}`),
    enabled: !!id,
  });
}

export function useCreateDeliveryNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<DeliveryNote>) => api.post<DeliveryNote>('/api/delivery-notes', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateDeliveryNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<DeliveryNote> }) =>
      api.patch<DeliveryNote>(`/api/delivery-notes/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useConfirmDeliveryNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch<DeliveryNote>(`/api/delivery-notes/${id}/confirm`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeliverDeliveryNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch<DeliveryNote>(`/api/delivery-notes/${id}/deliver`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCancelDeliveryNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch<DeliveryNote>(`/api/delivery-notes/${id}/cancel`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useGenerateDeliveryNoteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<{ note: DeliveryNote; invoice: unknown }>(`/api/delivery-notes/${id}/invoice`),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
