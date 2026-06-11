import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { Product } from '@/modelTypes/product';

export const productKeys = {
  all: ['products'] as const,
  lists: () => [...productKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) => [...productKeys.lists(), filters] as const,
  details: () => [...productKeys.all, 'detail'] as const,
  detail: (id: string) => [...productKeys.details(), id] as const,
};

export function useProducts(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: productKeys.list(filters),
    queryFn: () => api.get<Product[]>('/api/products', filters as any),
  });
}

export function useProductsByCategory(categoryId: string) {
  return useQuery({
    queryKey: productKeys.list({ categoryId }),
    queryFn: () => api.get<Product[]>('/api/products', { categoryId }),
    enabled: !!categoryId,
  });
}

export function useProductsBySupplier(supplierId: string) {
  return useQuery({
    queryKey: productKeys.list({ supplierId }),
    queryFn: () => api.get<Product[]>('/api/products', { supplierId }),
    enabled: !!supplierId,
  });
}

export function useActiveProducts(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: productKeys.list({ ...filters, active: true }),
    queryFn: () => api.get<Product[]>('/api/products', { ...filters, active: true } as any),
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: productKeys.detail(id),
    queryFn: () => api.get<Product>(`/api/products/${id}`),
    enabled: !!id,
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Product>) => api.post<Product>('/api/products', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: productKeys.lists() });
    },
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Product> }) =>
      api.patch<Product>(`/api/products/${id}`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: productKeys.lists() });
      qc.invalidateQueries({ queryKey: productKeys.detail(id) });
    },
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/products/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: productKeys.lists() });
    },
  });
}
