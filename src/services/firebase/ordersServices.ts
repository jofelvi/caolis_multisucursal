/**
 * Orders Services using REST API
 */

import { queryDocuments, getAllDocuments } from './firestoreRest';
import { OrderStatusEnum } from '@/shared';
import { Order } from '@/modelTypes/order';

export const getActiveOrders = async (): Promise<Order[]> => {
  // REST API doesn't support NOT_IN, so get all and filter in memory
  const allOrders = await getAllDocuments<Order>('orders');
  return allOrders.filter(
    order => !['DELIVERED', 'CANCELLED', 'PAID', 'CREDIT'].includes(order.status)
  );
};

export const getOrdersByTable = async (tableId: string): Promise<Order[]> => {
  return await queryDocuments<Order>(
    'orders',
    'tableId',
    'EQUAL',
    tableId
  );
};

export const getOrdersByStatus = async (
  status: OrderStatusEnum,
): Promise<Order[]> => {
  return await queryDocuments<Order>(
    'orders',
    'status',
    'EQUAL',
    status
  );
};
