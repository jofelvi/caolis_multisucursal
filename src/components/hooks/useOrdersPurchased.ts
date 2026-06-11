import { usePurchaseOrders } from '@/hooks/usePurchaseOrders';

export function useOrdersPurchased() {
  const { data, isLoading, error, refetch } = usePurchaseOrders();

  return {
    ordersPurchased: data ?? [],
    loading: isLoading,
    error: error?.message ?? null,
    refetch: () => void refetch(),
  };
}
