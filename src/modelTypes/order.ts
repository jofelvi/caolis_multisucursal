import {
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
} from '@/shared';
import { OrderItem } from '@/modelTypes/orderItem';

export type OcrStatus = 'ok' | 'mismatch' | 'fraud_suspect' | 'failed';

export interface OcrPerImage {
  url: string;
  refs: string[];
  amountsBs: number[];
  codes: string[];
  type?: string | null;
  status?: string | null;
  durationMs?: number;
}

export interface PendingPaymentOcr {
  processedAt: Date | string;
  status: OcrStatus;
  imagesProcessed: number;
  extractedRefs: string[];
  extractedShortRefs: string[];
  extractedAmountsBs: number[];
  extractedCodes: string[];
  inputRefs: string[];
  warnings: string[];
  duplicateInOtherOrders: Array<{
    part: string;
    source: string;
    orderId: string;
    amount?: number;
    method?: string;
    reference?: string;
    createdAt?: Date | string;
  }>;
  perImage: OcrPerImage[];
}

export interface PendingPaymentEntry {
  method: PaymentMethodEnum;
  amount: number;
  amountBs: number;
  reference?: string | null;
  pagoMovilPhone?: string | null;
  pagoMovilCedula?: string | null;
  pagoMovilBanco?: string | null;
  proofUrls?: string[] | null;
  ocr?: PendingPaymentOcr | null;
}

export interface Order {
  id: string;
  orderNumber?: string | null; // Numero legible: "A001-08-04-2026"
  tableId?: string | null; // Null para ordenes para llevar o de zona
  waiterId?: string | null; // Mesonero asignado (ordenes de zona)
  customerAlias?: string | null; // Alias del cliente para identificacion rapida
  associateNumber?: string | null; // Numero de asociado/miembro (opcional)
  sector?: string | null; // Sector/zona donde se atiende (piscina, tenis, etc.)
  customerId?: string | null;
  userId: string; // Mesero que tomó la orden
  status: OrderStatusEnum;
  items: OrderItem[];
  subtotal: number;
  serviceCharge: number; // 10% del subtotal cuando hay waiterId
  tax: number;
  total: number;
  tipAmount?: number; // Propina registrada al procesar el pago
  liquidacionId?: string | null; // ID de la liquidacion a la que pertenece
  paymentMethod?: PaymentMethodEnum | null;
  orderType?: OrderTypeEnum | null;
  paymentStatus: PaymentStatusEnum | null;
  notes?: string | null;
  paymentReference?: string | null;
  bcvRate?: number;
  paymentAmountBs?: number | null;
  paymentProofUrls?: string[] | null;
  pagoMovilPhone?: string | null;
  pagoMovilCedula?: string | null;
  pagoMovilBanco?: string | null;
  pendingPayments?: PendingPaymentEntry[] | null;
  // Rechazo de pago por verificar (cajero rechaza el comprobante)
  paymentRejected?: boolean;
  paymentRejectionReason?: string | null;
  paymentRejectedAt?: Date | null;
  paymentRejectedBy?: string | null; // userId del que rechazo
  tableName?: string | null;
  // Pago de comision al mesonero
  comisionPagada?: boolean;
  comisionPagadaAt?: Date | string | null;
  comisionPagoId?: string | null;
  createdAt: Date;
  updatedAt?: Date;
}
