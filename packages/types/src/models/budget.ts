import { BudgetStatusEnum } from '../enums/enumShared';

export interface BudgetItem {
  productId: string;
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export type DiscountType = 'fixed' | 'percentage';

export interface Budget {
  id: string;
  budgetNumber: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  eventName: string;
  eventDate?: Date;
  eventGuests?: number;
  items: BudgetItem[];
  subtotal: number;
  serviceCharge: number;
  tax: number;
  discountType: DiscountType;
  discountValue: number;
  discount: number;
  total: number;
  notes?: string;
  status: BudgetStatusEnum;
  validUntil?: Date;
  createdAt: Date;
  updatedAt?: Date;
  createdBy: string;
}
