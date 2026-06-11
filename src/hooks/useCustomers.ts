import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { Customer } from '@/modelTypes/customer';

export const customerKeys = {
  all: ['customers'] as const,
  lists: () => [...customerKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) => [...customerKeys.lists(), filters] as const,
  details: () => [...customerKeys.all, 'detail'] as const,
  detail: (id: string) => [...customerKeys.details(), id] as const,
  byMember: (action: string) => [...customerKeys.all, 'member', action] as const,
  search: (q: string) => [...customerKeys.all, 'search', q] as const,
};

export function useCustomers(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: customerKeys.list(filters),
    queryFn: () => api.get<Customer[]>('/api/customers', filters as any),
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: () => api.get<Customer>(`/api/customers/${id}`),
    enabled: !!id,
  });
}

export function useSearchCustomers(q: string) {
  return useQuery({
    queryKey: customerKeys.search(q),
    queryFn: () => api.get<Customer[]>('/api/customers/search', { q }),
    enabled: !!q && q.length > 2,
  });
}

interface MemberResponse {
  accion: string | number;
  cedula: string;
  nombre: string;
}

export function useCustomerByMember(action: string) {
  return useQuery({
    queryKey: customerKeys.byMember(action),
    queryFn: async (): Promise<Customer | null> => {
      const padded = String(action).padStart(5, '0');
      // 1. El socio ya puede existir como customer en Mongo (migrado). Si
      //    existe, usamos ese — tiene id real y todos los campos.
      try {
        const results = await api.get<Customer[]>('/api/customers/search', { q: padded });
        const match = results.find(
          (c) => c.memberAction === padded || c.memberAction === action,
        );
        if (match) return match;
      } catch {
        // ignorar y caer al fallback
      }
      // 2. Fallback: lookup al endpoint /api/public/members (Mongo, col
      //    `members`). Devolvemos una shape compatible con Customer pero
      //    con id vacio — el llamador debe detectar esto y forzar al
      //    usuario a crear/seleccionar un customer real antes de crear
      //    account-receivable.
      try {
        const member = await api.get<MemberResponse>(`/api/public/members/${action}`);
        if (!member?.nombre) return null;
        return {
          id: '',
          name: member.nombre,
          phone: '',
          memberAction: padded,
          identificationId: member.cedula || '',
          isActive: true,
        } as unknown as Customer;
      } catch {
        return null;
      }
    },
    enabled: !!action,
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Customer>) => api.post<Customer>('/api/customers', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: customerKeys.lists() });
    },
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Customer> }) =>
      api.patch<Customer>(`/api/customers/${id}`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: customerKeys.lists() });
      qc.invalidateQueries({ queryKey: customerKeys.detail(id) });
    },
  });
}

export function useDeleteCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/customers/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: customerKeys.lists() });
    },
  });
}
