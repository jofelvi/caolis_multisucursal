import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api/apiClient';

export interface DailySalesData {
  date: string;
  total: number;
  count: number;
  subtotal: number;
  tax: number;
}

export interface SalesAggregateData {
  total: number;
  count: number;
  subtotal: number;
  tax: number;
  avgOrderValue: number;
}

export interface TopProductData {
  _id: string;
  name: string;
  quantity: number;
  total: number;
  count: number;
}

export interface TopWaiterData {
  _id: string;
  waiterName: string;
  orderCount: number;
  totalSales: number;
  totalServiceCharge: number;
  avgOrderValue: number;
}

export const analyticsKeys = {
  all: ['analytics'] as const,
  sales: () => [...analyticsKeys.all, 'sales'] as const,
  salesWeekly: () => [...analyticsKeys.sales(), 'weekly'] as const,
  salesByInterval: (interval: string) =>
    [...analyticsKeys.sales(), 'interval', interval] as const,
  topProducts: (from?: string, to?: string) =>
    [...analyticsKeys.all, 'topProducts', from, to] as const,
  topWaiters: (from?: string, to?: string) =>
    [...analyticsKeys.all, 'topWaiters', from, to] as const,
};

export function useWeeklySales() {
  return useQuery({
    queryKey: analyticsKeys.salesWeekly(),
    queryFn: () => api.get<DailySalesData[]>('/api/analytics/sales/weekly'),
  });
}

export function useSalesByInterval(interval: 'today' | 'week' | 'month' = 'today') {
  return useQuery({
    queryKey: analyticsKeys.salesByInterval(interval),
    queryFn: () =>
      api.get<SalesAggregateData>('/api/analytics/sales', { interval } as any),
  });
}

export function useTopProducts(from?: Date, to?: Date) {
  return useQuery({
    queryKey: analyticsKeys.topProducts(
      from?.toISOString(),
      to?.toISOString(),
    ),
    queryFn: () =>
      api.get<TopProductData[]>('/api/analytics/top-products', {
        from: from?.toISOString(),
        to: to?.toISOString(),
      } as any),
  });
}

export function useTopWaiters(from?: Date, to?: Date) {
  return useQuery({
    queryKey: analyticsKeys.topWaiters(
      from?.toISOString(),
      to?.toISOString(),
    ),
    queryFn: () =>
      api.get<TopWaiterData[]>('/api/analytics/top-waiters', {
        from: from?.toISOString(),
        to: to?.toISOString(),
      } as any),
  });
}
