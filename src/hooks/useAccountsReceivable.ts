import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';
import { AccountReceivable } from '@/modelTypes/accountReceivable';

export const arKeys = {
  all: ['accountsReceivable'] as const,
  lists: () => [...arKeys.all, 'list'] as const,
  list: (filters?: Record<string, unknown>) => [...arKeys.lists(), filters] as const,
  details: () => [...arKeys.all, 'detail'] as const,
  detail: (id: string) => [...arKeys.details(), id] as const,
  byCustomer: (customerId: string) => [...arKeys.all, 'customer', customerId] as const,
};

export function useAccountsReceivable(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: arKeys.list(filters),
    queryFn: () => api.get<AccountReceivable[]>('/api/accounts-receivable', filters as any),
  });
}

export function useAccountsReceivableByCustomer(customerId: string) {
  return useQuery({
    queryKey: arKeys.byCustomer(customerId),
    queryFn: () =>
      api.get<AccountReceivable[]>('/api/accounts-receivable', { customerId } as any),
    enabled: !!customerId,
  });
}

export function useAccountsReceivableRecord(id: string) {
  return useQuery({
    queryKey: arKeys.detail(id),
    queryFn: () => api.get<AccountReceivable>(`/api/accounts-receivable/${id}`),
    enabled: !!id,
  });
}

export function useGetPublicAccountsReceivable(id: string) {
  return useQuery({
    queryKey: ['publicAR', id],
    queryFn: () => api.get<AccountReceivable>(`/api/public/accounts-receivable/${id}`),
    enabled: !!id,
  });
}

export function useCreateAccountsReceivable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<AccountReceivable>) =>
      api.post<AccountReceivable>('/api/accounts-receivable', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: arKeys.lists() });
    },
  });
}

export function useUpdateAccountsReceivable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<AccountReceivable> }) =>
      api.patch<AccountReceivable>(`/api/accounts-receivable/${id}`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: arKeys.lists() });
      qc.invalidateQueries({ queryKey: arKeys.detail(id) });
    },
  });
}

export function useMergeAccounts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountIds: string[]) =>
      api.post('/api/accounts-receivable/merge', { accountIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: arKeys.lists() });
    },
  });
}

export function useUnmergeAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) =>
      api.post('/api/accounts-receivable/unmerge', { accountId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: arKeys.lists() });
    },
  });
}

export function useDeleteAccountsReceivable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/accounts-receivable/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: arKeys.lists() });
    },
  });
}
