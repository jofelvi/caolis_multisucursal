/**
 * Sales Analytics Service using REST API
 */

import { queryDocuments } from './firestoreRest';
import { Order } from '@/modelTypes/order';
import { PaymentStatusEnum } from '@/shared';

export interface WeeklySalesData {
  day: string;
  sales: number;
  orders: number;
}

export interface SalesInterval {
  total: number;
  orders: number;
  period: string;
}

export enum SalesIntervalEnum {
  TODAY = 'today',
  YESTERDAY = 'yesterday',
  CURRENT_WEEK = 'currentWeek',
  PREVIOUS_WEEK = 'previousWeek',
  CURRENT_MONTH = 'currentMonth',
  PREVIOUS_MONTH = 'previousMonth',
}

// Helper function to convert date values
function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  if (typeof value === 'object' && value !== null) {
    // Handle Firestore timestamp format
    const obj = value as { seconds?: number; _seconds?: number };
    if (obj.seconds) return new Date(obj.seconds * 1000);
    if (obj._seconds) return new Date(obj._seconds * 1000);
  }
  return new Date();
}

class SalesAnalyticsService {
  async getWeeklySalesData(): Promise<WeeklySalesData[]> {
    try {
      // Get the start of the current week (Monday)
      const now = new Date();
      const dayOfWeek = now.getDay();
      const monday = new Date(now);
      monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
      monday.setHours(0, 0, 0, 0);

      // Get the end of the current week (Sunday)
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);

      // Query paid orders only
      const allOrders = await queryDocuments<Order>(
        'orders',
        'paymentStatus',
        'EQUAL',
        PaymentStatusEnum.PAID
      );

      // Filter orders within the current week
      const orders = allOrders.filter((order) => {
        if (!order.createdAt) return false;
        const orderDate = toDate(order.createdAt);
        return orderDate >= monday && orderDate <= sunday;
      });

      // Initialize data for all days of the week
      const daysOfWeek = [
        'Lunes',
        'Martes',
        'Miércoles',
        'Jueves',
        'Viernes',
        'Sábado',
        'Domingo',
      ];

      const weeklySalesData: WeeklySalesData[] = daysOfWeek.map((day) => ({
        day,
        sales: 0,
        orders: 0,
      }));

      // Process orders and group by day of week
      orders.forEach((order) => {
        if (order.createdAt && order.total) {
          const orderDate = toDate(order.createdAt);
          const dayIndex = orderDate.getDay();
          // Convert Sunday (0) to index 6, Monday (1) to index 0, etc.
          const adjustedDayIndex = dayIndex === 0 ? 6 : dayIndex - 1;

          weeklySalesData[adjustedDayIndex].sales += order.total;
          weeklySalesData[adjustedDayIndex].orders += 1;
        }
      });

      return weeklySalesData;
    } catch (error) {
      console.error('Error in getWeeklySalesData:', error);
      return [];
    }
  }

  async getSalesDataByInterval(
    interval: SalesIntervalEnum,
  ): Promise<SalesInterval> {
    try {
      let startDate: Date;
      let endDate: Date;
      let period: string;

      const now = new Date();

      switch (interval) {
        case SalesIntervalEnum.TODAY:
          startDate = new Date(now);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(now);
          endDate.setHours(23, 59, 59, 999);
          period = 'Hoy';
          break;

        case SalesIntervalEnum.YESTERDAY:
          startDate = new Date(now);
          startDate.setDate(now.getDate() - 1);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(now);
          endDate.setDate(now.getDate() - 1);
          endDate.setHours(23, 59, 59, 999);
          period = 'Ayer';
          break;

        case SalesIntervalEnum.CURRENT_WEEK: {
          const dow = now.getDay();
          startDate = new Date(now);
          startDate.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1));
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          const fmtStart = startDate.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
          const fmtEnd = endDate.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
          period = `Semana ${fmtStart} - ${fmtEnd}`;
          break;
        }

        case SalesIntervalEnum.PREVIOUS_WEEK: {
          const dow2 = now.getDay();
          const thisMonday = new Date(now);
          thisMonday.setDate(now.getDate() - (dow2 === 0 ? 6 : dow2 - 1));
          startDate = new Date(thisMonday);
          startDate.setDate(thisMonday.getDate() - 7);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          const fmtS = startDate.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
          const fmtE = endDate.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
          period = `Semana ${fmtS} - ${fmtE}`;
          break;
        }

        case SalesIntervalEnum.CURRENT_MONTH:
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
          endDate.setHours(23, 59, 59, 999);
          period = now.toLocaleDateString('es-ES', {
            month: 'long',
            year: 'numeric',
          });
          break;

        case SalesIntervalEnum.PREVIOUS_MONTH:
          startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          endDate = new Date(now.getFullYear(), now.getMonth(), 0);
          endDate.setHours(23, 59, 59, 999);
          const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          period = prevMonth.toLocaleDateString('es-ES', {
            month: 'long',
            year: 'numeric',
          });
          break;

        default:
          throw new Error('Invalid interval');
      }

      // Query paid orders only
      const allOrders = await queryDocuments<Order>(
        'orders',
        'paymentStatus',
        'EQUAL',
        PaymentStatusEnum.PAID
      );

      // Filter orders within the specified interval
      const orders = allOrders.filter((order) => {
        if (!order.createdAt) return false;
        const orderDate = toDate(order.createdAt);
        return orderDate >= startDate && orderDate <= endDate;
      });

      // Calculate totals
      const total = orders.reduce((sum, order) => sum + (order.total || 0), 0);
      const orderCount = orders.length;

      return {
        total,
        orders: orderCount,
        period,
      };
    } catch (error) {
      console.error('Error in getSalesDataByInterval:', error);
      return {
        total: 0,
        orders: 0,
        period: 'Error',
      };
    }
  }
}

export const salesAnalyticsService = new SalesAnalyticsService();
