import { InvoiceStatusEnum } from '@/shared';

export interface AccountReceivable {
  id: string;
  customerId: string;
  customerName: string;
  orderId?: string | null;
  invoiceNumber: string;
  amount: number;
  paidAmount: number;
  dueDate: Date;
  status: InvoiceStatusEnum;
  description?: string | null;
  createdAt: Date;
  updatedAt?: Date | null;
  // Campos para unificacion de cuentas
  isMerged?: boolean;
  mergedIntoId?: string | null;
  isConsolidated?: boolean;
  mergedAccountIds?: string[];
  mergedOrderIds?: string[];
  lastNotificationAt?: Date | string | null;
  lastNotificationChannel?: string | null;
}
