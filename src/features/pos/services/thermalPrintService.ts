import { Order } from '@/modelTypes/order';
import { OrderItem } from '@/modelTypes/orderItem';
import { Payment } from '@/modelTypes/payment';
import { PaymentMethodEnum } from '@/shared';
import { api } from '@/services/api/apiClient';

const PRINT_SERVICE_URL = 'http://127.0.0.1:6441';
const PRINT_TIMEOUT = 8000;

type PrintJobType = 'receipt' | 'comanda' | 'precuenta';

/** Enqueues a print job via NestJS API */
async function enqueuePrintJob(type: PrintJobType, payload: Record<string, unknown>): Promise<void> {
  await api.post('/api/print-queue', {
    type,
    payload,
  });
}

/** Attempts local HTTP print service, falls back to NestJS API queue if unavailable */
async function printWithFallback(
  endpoint: string,
  type: PrintJobType,
  payload: Record<string, unknown>,
): Promise<{ success: boolean; error?: string; via?: 'local' | 'queue' }> {
  // Intentar HTTP local primero
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRINT_TIMEOUT);

    const response = await fetch(`${PRINT_SERVICE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (response.ok) {
      return { success: true, via: 'local' };
    }

    const errorData = await response.json().catch(() => ({})) as { error?: string };
    // Si el servicio respondió pero con error, no intentar API queue
    return { success: false, error: errorData.error || `HTTP ${response.status}` };
  } catch {
    // HTTP local no disponible → encolar en NestJS API
    try {
      await enqueuePrintJob(type, payload);
      return { success: true, via: 'queue' };
    } catch (queueError) {
      const message = queueError instanceof Error ? queueError.message : 'Error desconocido';
      return { success: false, error: `Impresión local no disponible y error al encolar: ${message}` };
    }
  }
}

interface PrintRequest {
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
  items: {
    quantity: number;
    name: string;
    unitPrice: number;
    total: number;
  }[];
  subtotal: number;
  tax: number;
  taxLabel?: string;
  total: number;
  currency?: string;
  payments: {
    method: string;
    methodLabel: string;
    amount: number;
  }[];
  qrData?: string;
  customerName?: string;
  customerRif?: string;
  footerMessage?: string;
  footerBrand?: string;
}

const paymentMethodLabels: Record<PaymentMethodEnum, string> = {
  [PaymentMethodEnum.CASH_BS]: 'Efectivo Bs',
  [PaymentMethodEnum.CASH_USD]: 'Efectivo USD',
  [PaymentMethodEnum.CARD]: 'Tarjeta Debito/Credito',
  [PaymentMethodEnum.TRANSFER]: 'Transferencia Bancaria',
  [PaymentMethodEnum.PAGO_MOVIL]: 'Pago Movil',
  [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: 'Pago Movil Manual',
  [PaymentMethodEnum.MIXED]: 'Pago Mixto',
  [PaymentMethodEnum.PENDING]: 'Pago Pendiente',
};

/**
 * Disponibilidad del servicio de impresion. Intenta:
 * 1. Print service local (127.0.0.1:6441) — imprime directo si corremos en
 *    la misma PC que tiene la impresora.
 * 2. Fallback: consulta GET /api/print-queue/service-status del backend. Si
 *    hay al menos un print-service conectado al gateway, podemos encolar y
 *    ese servicio consumira el job via WebSocket/polling.
 * Retorna true si CUALQUIERA de los dos esta disponible.
 */
export async function checkPrintService(): Promise<boolean> {
  // 1. Intento local
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${PRINT_SERVICE_URL}/status`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (response.ok) return true;
  } catch {
    // cae al fallback
  }

  // 2. Fallback: print service remoto conectado al backend via WS
  try {
    const remote = await api.get<{ connected: boolean }>(
      '/api/print-queue/service-status',
    );
    return remote?.connected === true;
  } catch {
    return false;
  }
}

export function buildPrintPayload(
  order: Order,
  payments: Payment[],
  options?: {
    bcvRate?: number;
    tipAmount?: number;
    customerName?: string;
    customerRif?: string;
    storeConfig?: {
      name?: string;
      receiptSubtitle?: string;
      address?: string;
      phone?: string;
      rif?: string;
      pagoMovilPhone?: string;
      pagoMovilCedula?: string;
      pagoMovilBank?: string;
      receiptFooter?: string;
    };
  },
): PrintRequest {
  const now = new Date();
  const bcvRate = options?.bcvRate || 0;
  const tipAmount = options?.tipAmount || order.tipAmount || 0;
  const totalWithTip = order.total + tipAmount;
  const totalBs = bcvRate > 0 ? totalWithTip * bcvRate : 0;
  const store = options?.storeConfig ?? {};

  return {
    businessName: store.name ?? (process.env.NEXT_PUBLIC_COMPANY_NAME ?? 'Caolis POS'),
    businessSubtitle: store.receiptSubtitle ?? 'Restaurante & Bar',
    address: store.address ?? '',
    phone: store.phone ?? '',
    rif: store.rif ?? '',

    orderNumber: order.id.slice(-8).toUpperCase(),
    date: now.toLocaleDateString('es-VE'),
    time: now.toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    table: order.tableId || undefined,
    orderType:
      order.orderType === 'dine-in'
        ? 'En mesa'
        : order.orderType === 'takeaway'
          ? 'Para llevar'
          : undefined,

    items: order.items.map((item) => ({
      quantity: item.quantity,
      name: item.name,
      unitPrice: item.unitPrice,
      total: item.total,
    })),

    subtotal: order.subtotal,
    serviceCharge: order.serviceCharge > 0 ? order.serviceCharge : undefined,
    tip: tipAmount > 0 ? tipAmount : undefined,
    tax: order.tax,
    taxLabel: 'IVA (16%)',
    total: totalWithTip,
    currency: 'USD',
    bcvRate: bcvRate > 0 ? bcvRate : undefined,
    totalBs: totalBs > 0 ? totalBs : undefined,

    payments: payments.map((p) => ({
      method: p.method,
      methodLabel: paymentMethodLabels[p.method] || p.method,
      amount: p.amount,
    })),

    qrData: store.pagoMovilPhone
      ? `${store.pagoMovilBank ?? ''}|${store.pagoMovilPhone}|${store.pagoMovilCedula ?? ''}|${store.name ?? 'Caolis POS'}`
      : undefined,
    customerName: options?.customerName ?? undefined,
    customerRif: options?.customerRif ?? undefined,
    footerMessage: store.receiptFooter ?? 'Gracias por su preferencia!',
    footerBrand: (store.name ?? 'Caolis POS') + ' POS',
  };
}

interface ComandaRequest {
  orderNumber: string;
  date: string;
  time: string;
  table?: string;
  waiter?: string;
  orderType: string;
  items: {
    quantity: number;
    name: string;
    notes?: string;
    station?: 'KITCHEN' | 'BAR' | null;
  }[];
  comment?: string;
  cajaSummary?: boolean;
  isCopy?: boolean;
}

interface PrintComandaOptions {
  tableId?: string | null;
  tableName?: string | null;
  waiterName?: string | null;
  cajaSummary?: boolean;
  isCopy?: boolean;
}

export async function printComanda(
  order: Order,
  newItems: OrderItem[],
  options: PrintComandaOptions = {},
): Promise<{ success: boolean; error?: string; via?: 'local' | 'queue' }> {
  const { tableId, tableName, waiterName, cajaSummary, isCopy } = options;
  const now = new Date();

  let displayOrderType = 'En mesa';
  if (order.orderType === 'takeaway') {
    displayOrderType = 'PARA LLEVAR';
  } else if (order.sector) {
    const sectorLabels: Record<string, string> = {
      piscina: 'Piscina', tenis: 'Tenis', futbol: 'Futbol',
      beisbol: 'Beisbol', salon_principal: 'Salon', canchas: 'Canchas',
    };
    const zoneName = sectorLabels[order.sector] ?? order.sector;
    displayOrderType = `Zona: ${zoneName}`;
  } else if (!tableId && !order.tableId) {
    displayOrderType = 'PARA LLEVAR';
  }

  const payload: ComandaRequest = {
    orderNumber: order.id.slice(-8).toUpperCase(),
    date: now.toLocaleDateString('es-VE'),
    time: now.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
    table: tableName ?? (tableId ? tableId : undefined),
    waiter: waiterName ?? undefined,
    orderType: displayOrderType,
    items: newItems.map((item) => ({
      quantity: isCopy ? item.quantity : item.quantity - (item.sentQty ?? 0),
      name: item.name,
      notes: item.notes ?? undefined,
      station: item.station ?? undefined,
    })),
    comment: order.notes ?? undefined,
    cajaSummary: cajaSummary ?? false,
    isCopy: isCopy ?? false,
  };

  return printWithFallback('/print-comanda', 'comanda', payload as unknown as Record<string, unknown>);
}

interface PrecuentaOptions {
  tableName?: string | null;
  waiterName?: string | null;
  bcvRate?: number;
}

export async function printPrecuenta(
  order: Order,
  options: PrecuentaOptions = {},
): Promise<{ success: boolean; error?: string; via?: 'local' | 'queue' }> {
  const now = new Date();
  const bcvRate = options.bcvRate || 0;
  const totalBs = bcvRate > 0 ? order.total * bcvRate : 0;
  const payload = {
    businessName: 'Caolis POS',
    orderNumber: order.id.slice(-8).toUpperCase(),
    date: now.toLocaleDateString('es-VE'),
    time: now.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
    table: options.tableName ?? order.tableId ?? undefined,
    waiter: options.waiterName ?? undefined,
    items: order.items.map((item) => ({
      quantity: item.quantity,
      name: item.name,
      unitPrice: item.unitPrice,
      total: item.total,
    })),
    subtotal: order.subtotal,
    serviceCharge: order.serviceCharge || 0,
    total: order.total,
    currency: 'USD',
    bcvRate: bcvRate > 0 ? bcvRate : undefined,
    totalBs: totalBs > 0 ? totalBs : undefined,
  };

  return printWithFallback('/print-precuenta', 'precuenta', payload as unknown as Record<string, unknown>);
}

export async function printThermalReceipt(
  order: Order,
  payments: Payment[],
  options?: { bcvRate?: number; tipAmount?: number; customerName?: string; customerRif?: string },
): Promise<{ success: boolean; error?: string; via?: 'local' | 'queue' }> {
  const payload = buildPrintPayload(order, payments, options);
  return printWithFallback('/print', 'receipt', payload as unknown as Record<string, unknown>);
}
