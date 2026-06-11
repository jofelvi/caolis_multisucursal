export type DeliveryNoteStatus = 'draft' | 'confirmed' | 'delivered' | 'cancelled';
export type DeliveryDestType = 'internal' | 'external';

export interface DeliveryItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface DeliveryNote {
  id: string;
  _id: string;
  storeId: string;
  noteNumber: string;
  destType: DeliveryDestType;
  destStoreId?: string;
  destStoreName?: string;
  customerId?: string;
  customerName?: string;
  customerRif?: string;
  customerAddress?: string;
  items: DeliveryItem[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  taxPercent: number;
  status: DeliveryNoteStatus;
  invoiceId?: string;
  notes?: string;
  confirmedAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}
