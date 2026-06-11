/**
 * Purchase Order Services using REST API
 */

import { queryDocuments } from './firestoreRest';
import { PurchaseOrder } from '@/modelTypes/purchaseOrder';

export const getPurchaseOrdersBySupplier = async (
  supplierId: string,
): Promise<PurchaseOrder[]> => {
  return await queryDocuments<PurchaseOrder>(
    'purchaseOrders',
    'supplierId',
    'EQUAL',
    supplierId
  );
};

export const getPurchaseOrdersByStatus = async (
  status: string,
): Promise<PurchaseOrder[]> => {
  return await queryDocuments<PurchaseOrder>(
    'purchaseOrders',
    'status',
    'EQUAL',
    status
  );
};
