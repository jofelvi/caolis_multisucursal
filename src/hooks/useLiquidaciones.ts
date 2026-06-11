import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { LiquidacionMesonero } from '@/modelTypes/liquidacionMesonero';

export const liquidacionKeys = {
  all: ['liquidaciones'] as const,
  lists: () => [...liquidacionKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) =>
    [...liquidacionKeys.lists(), filters] as const,
  details: () => [...liquidacionKeys.all, 'detail'] as const,
  detail: (id: string) => [...liquidacionKeys.details(), id] as const,
  active: () => [...liquidacionKeys.all, 'active'] as const,
};

export function useLiquidaciones(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: liquidacionKeys.list(filters),
    queryFn: () => api.get<LiquidacionMesonero[]>('/api/liquidaciones', filters as any),
  });
}

export function useActiveLiquidacion() {
  return useQuery({
    queryKey: liquidacionKeys.active(),
    queryFn: () => api.get<LiquidacionMesonero>('/api/liquidaciones/active', {}),
  });
}

export function useLiquidacion(id: string) {
  return useQuery({
    queryKey: liquidacionKeys.detail(id),
    queryFn: () => api.get<LiquidacionMesonero>(`/api/liquidaciones/${id}`),
    enabled: !!id,
  });
}

export function useAbrirLiquidacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<LiquidacionMesonero>) =>
      api.post<LiquidacionMesonero>('/api/liquidaciones/abrir', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: liquidacionKeys.lists() });
      qc.invalidateQueries({ queryKey: liquidacionKeys.active() });
    },
  });
}

export function useCerrarLiquidacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post(`/api/liquidaciones/${id}/cerrar`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: liquidacionKeys.lists() });
      qc.invalidateQueries({ queryKey: liquidacionKeys.active() });
    },
  });
}

export function useVincularOrden() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ liquidacionId, orderId }: { liquidacionId: string; orderId: string }) =>
      api.post(`/api/liquidaciones/${liquidacionId}/vincular/${orderId}`, {}),
    onSuccess: (_, { liquidacionId }) => {
      qc.invalidateQueries({ queryKey: liquidacionKeys.detail(liquidacionId) });
      qc.invalidateQueries({ queryKey: liquidacionKeys.lists() });
    },
  });
}
