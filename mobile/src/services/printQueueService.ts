import { api } from './api/apiClient';
import { Order, OrderItem, PaymentMethodEnum } from '../types';

interface PrintPayload {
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
  items: { quantity: number; name: string; unitPrice: number; total: number }[];
  subtotal: number;
  tax: number;
  taxLabel?: string;
  total: number;
  currency?: string;
  payments: { method: string; methodLabel: string; amount: number }[];
  qrData?: string;
  footerMessage?: string;
  footerBrand?: string;
}

interface ComandaPayload {
  orderNumber: string;
  date: string;
  time: string;
  table?: string;
  waiter?: string;
  orderType: string;
  items: { quantity: number; name: string; notes?: string; station?: 'KITCHEN' | 'BAR' | null }[];
  comment?: string;
  cajaSummary?: boolean;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH_BS: 'Efectivo Bs',
  CASH_USD: 'Efectivo USD',
  CARD: 'Tarjeta Debito/Credito',
  TRANSFER: 'Transferencia Bancaria',
  PAGO_MOVIL: 'Pago Movil',
  MIXED: 'Pago Mixto',
  PENDING: 'Pago Pendiente',
};

const SECTOR_DISPLAY: Record<string, string> = {
  piscina: 'PISCINA',
  tenis: 'Tenis',
  futbol: 'Futbol',
  beisbol: 'Beisbol',
  salon_principal: 'Salon',
  canchas: 'Canchas',
};

function formatNow() {
  const now = new Date();
  return {
    date: now.toLocaleDateString('es-VE'),
    time: now.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
  };
}

export const printQueueService = {
  async enqueuePrintPrecuenta(
    order: Order,
    options?: { bcvRate?: number; waiterName?: string },
  ): Promise<void> {
    const { date, time } = formatNow();
    const bcvRate = options?.bcvRate ?? 0;
    const totalBs = bcvRate > 0 ? order.total * bcvRate : 0;

    const payload = {
      businessName: 'Arena Elite Gaming',
      orderNumber: order.id.slice(-8).toUpperCase(),
      date,
      time,
      table: order.tableName ?? undefined,
      waiter: options?.waiterName ?? undefined,
      items: order.items.map((item) => ({
        quantity: item.quantity,
        name: item.productName,
        unitPrice: item.unitPrice,
        total: item.totalPrice,
      })),
      subtotal: order.subtotal,
      serviceCharge: order.serviceCharge ?? 0,
      total: order.total,
      currency: 'USD',
      bcvRate: bcvRate > 0 ? bcvRate : undefined,
      totalBs: totalBs > 0 ? totalBs : undefined,
    };

    await api.post('/api/print-queue', { type: 'precuenta', payload });
  },

  async enqueuePrintReceipt(
    order: Order,
    payments: { method: PaymentMethodEnum; amount: number }[],
  ): Promise<void> {
    const { date, time } = formatNow();

    const payload: PrintPayload = {
      businessName: 'Arena Elite Gaming',
      businessSubtitle: 'Restaurante & Bar',
      address: 'Centro Hispano, Maracay',
      phone: '0412-364-1869',
      rif: 'J-507394573',
      orderNumber: order.id.slice(-8).toUpperCase(),
      date,
      time,
      table: order.tableName ?? undefined,
      orderType: order.tableId ? 'En mesa' : order.sector ? 'Zona' : 'Para llevar',
      items: order.items.map((item) => ({
        quantity: item.quantity,
        name: item.productName,
        unitPrice: item.unitPrice,
        total: item.totalPrice,
      })),
      subtotal: order.subtotal,
      tax: order.tax ?? 0,
      taxLabel: 'IVA (16%)',
      total: order.total,
      currency: 'USD',
      payments: payments.map((p) => ({
        method: p.method,
        methodLabel: PAYMENT_METHOD_LABELS[p.method] ?? p.method,
        amount: p.amount,
      })),
      qrData: 'BNC-0191|04128846470|V15368363|Arena Restobar',
      footerMessage: 'Gracias por su preferencia!',
      footerBrand: 'Arena Elite Gaming POS',
    };

    await api.post('/api/print-queue', { type: 'receipt', payload });
  },

  async enqueuePrintComanda(
    order: {
      id: string;
      tableId?: string | null;
      tableName?: string | null;
      sector?: string | null;
      orderType?: string | null;
      notes?: string | null;
    },
    items: OrderItem[],
    options?: {
      waiterName?: string | null;
      cajaSummary?: boolean;
    },
  ): Promise<void> {
    const { date, time } = formatNow();
    const itemsToSend = items.filter((item) => item.quantity > 0);

    if (itemsToSend.length === 0) return;

    let displayType = order.tableId ? 'En mesa' : 'Para llevar';
    if (order.orderType === 'takeaway') {
      displayType = 'PARA LLEVAR';
    }
    if (order.sector) {
      const zoneName = SECTOR_DISPLAY[order.sector] ?? order.sector;
      displayType =
        order.orderType === 'takeaway'
          ? `PARA LLEVAR - Zona: ${zoneName}`
          : `Zona: ${zoneName}`;
    }

    const payload: ComandaPayload = {
      orderNumber: order.id.slice(-8).toUpperCase(),
      date,
      time,
      table: order.tableName ?? undefined,
      waiter: options?.waiterName ?? undefined,
      orderType: displayType,
      items: itemsToSend.map((item) => ({
        quantity: item.quantity,
        name: item.productName,
        notes: item.notes ?? undefined,
        station: item.station ?? undefined,
      })),
      comment: order.notes ?? undefined,
      cajaSummary: options?.cajaSummary ?? false,
    };

    await api.post('/api/print-queue', { type: 'comanda', payload });
  },
};

// ── Rondas de tobos / pack products ──

export interface RondaRequest {
  orderNumber: string;
  tableName?: string;
  productName: string;
  rondaNum: number;        // número de ronda completada (1, 2, 3…)
  unitsThisRound: number;  // unidades servidas en esta ronda (ej: 4)
  totalDelivered: number;  // total acumulado incluyendo esta ronda (ej: 8)
  totalUnits: number;      // total del pack (ej: 12)
  bartenderName?: string;
  time: string;            // hora de entrega "HH:MM"
}

export async function enqueuePrintRonda(data: RondaRequest): Promise<void> {
  await api.post('/api/print-queue', {
    type: 'ronda',
    station: 'BAR',
    tableName: data.tableName,
    orderNumber: data.orderNumber,
    payload: data,
  });
}
