export interface PrintItem {
  quantity: number;
  name: string;
  unitPrice: number;
  total: number;
}

export type ComandaStation = 'KITCHEN' | 'BAR';

export interface ComandaItem {
  quantity: number;
  name: string;
  notes?: string;
  station?: ComandaStation | null;
}

export interface ComandaRequest {
  orderNumber: string;
  date: string;
  time: string;
  table?: string;
  waiter?: string;
  orderType: string;
  items: ComandaItem[];
  comment?: string;
  cajaSummary?: boolean;
  isCopy?: boolean;
}

export interface PrintPayment {
  method: string;
  methodLabel: string;
  amount: number;
}

export interface PrintRequest {
  businessName: string;
  businessSubtitle?: string;
  address: string;
  phone: string;
  rif: string;

  orderNumber: string;
  date: string;
  time: string;
  table?: string;
  orderType?: string;

  items: PrintItem[];

  subtotal: number;
  serviceCharge?: number;
  tip?: number;
  tax: number;
  taxLabel?: string;
  total: number;
  currency?: string;
  bcvRate?: number;
  totalBs?: number;

  payments: PrintPayment[];

  qrData?: string;

  customerName?: string;
  customerRif?: string;

  footerMessage?: string;
  footerBrand?: string;
}

export interface PrecuentaRequest {
  businessName: string;
  orderNumber: string;
  date: string;
  time: string;
  table?: string;
  waiter?: string;
  items: PrintItem[];
  subtotal: number;
  serviceCharge?: number;
  total: number;
  currency?: string;
  bcvRate?: number;
  totalBs?: number;
}
