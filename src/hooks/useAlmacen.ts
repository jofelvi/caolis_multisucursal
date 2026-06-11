import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';

export interface AlmacenDiario {
  id: string;
  date: Date;
  status: 'open' | 'closed';
  openedAt: Date;
  closedAt?: Date;
  openedBy: string;
  closedBy?: string;
  movements: unknown[];
}

export interface AlmacenGeneral {
  id: string;
  productId: string;
  quantity: number;
  lastUpdated: Date;
}

export const almacenKeys = {
  all: ['almacen'] as const,
  diario: () => [...almacenKeys.all, 'diario'] as const,
  diarioActivo: () => [...almacenKeys.diario(), 'activo'] as const,
  general: () => [...almacenKeys.all, 'general'] as const,
};

export function useAlmacenDiarioActivo() {
  return useQuery({
    queryKey: almacenKeys.diarioActivo(),
    queryFn: () => api.get<AlmacenDiario>('/api/almacen/diario/activo'),
  });
}

export function useAlmacenGeneral() {
  return useQuery({
    queryKey: almacenKeys.general(),
    queryFn: () => api.get<AlmacenGeneral[]>('/api/almacen/general'),
  });
}

export function useAbrirDia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => api.post('/api/almacen/diario/abrir', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: almacenKeys.diario() });
    },
  });
}

export function useCerrarDia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => api.post('/api/almacen/diario/cerrar', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: almacenKeys.diario() });
    },
  });
}

export function useRegistrarMovimiento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: unknown) => api.post('/api/almacen/movimiento', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: almacenKeys.general() });
      qc.invalidateQueries({ queryKey: almacenKeys.diario() });
    },
  });
}
