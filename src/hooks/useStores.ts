import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { StoreConfig } from '@/shared/store/useStoreConfig';

const STORES_KEY = ['stores'];

export function useStores() {
  return useQuery({
    queryKey: STORES_KEY,
    queryFn: () => api.get<StoreConfig[]>('/api/stores'),
  });
}

export function useCreateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<StoreConfig>) => api.post<StoreConfig>('/api/stores', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}

export function useUpdateStore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ storeId, data }: { storeId: string; data: Partial<StoreConfig> }) =>
      api.patch<StoreConfig>(`/api/stores/${storeId}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: STORES_KEY }),
  });
}
