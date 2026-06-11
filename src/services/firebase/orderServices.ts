/**
 * Order Specific Service using REST API
 * Service específico para operaciones de órdenes que no están en el servicio genérico
 */

import { getDocumentById, updateDocument } from './firestoreRest';
import { OrderStatusEnum } from '@/shared/types/enumShared';
import { Order } from '@/modelTypes/order';

export class OrderService {
  private collectionName = 'orders';

  /**
   * Actualiza solo el estado de una orden
   * @param orderId ID de la orden
   * @param newStatus Nuevo estado de la orden
   */
  async updateOrderStatus(
    orderId: string,
    newStatus: OrderStatusEnum,
  ): Promise<void> {
    try {
      await updateDocument(this.collectionName, orderId, {
        status: newStatus,
        updatedAt: new Date(),
      });
    } catch {
      throw new Error('Failed to update order status');
    }
  }

  /**
   * Obtiene una orden por ID
   * @param orderId ID de la orden
   * @returns Orden o null si no existe
   */
  async getById(orderId: string): Promise<Order | null> {
    try {
      return await getDocumentById<Order>(this.collectionName, orderId);
    } catch {
      throw new Error('Failed to get order');
    }
  }

  /**
   * Actualiza múltiples campos de estado de una orden
   * @param orderId ID de la orden
   * @param updates Campos a actualizar
   */
  async updateOrderFields(
    orderId: string,
    updates: {
      status?: OrderStatusEnum;
      paymentStatus?: string;
      paymentMethod?: string;
      notes?: string;
      tableId?: string;
    },
  ): Promise<void> {
    try {
      await updateDocument(this.collectionName, orderId, {
        ...updates,
        updatedAt: new Date(),
      });
    } catch {
      throw new Error('Failed to update order fields');
    }
  }
}

// Exportar una instancia del servicio
export const orderSpecificService = new OrderService();
