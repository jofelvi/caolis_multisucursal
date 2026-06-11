/**
 * Servicio de Comisiones Directas
 *
 * Calcula comisiones directamente desde ordenes pagadas (PAID)
 * sin depender de liquidaciones/sesiones de trabajo.
 *
 * Formula:
 *   serviceCharge = subtotal * 0.10
 *   comisionMesonero = serviceCharge * 0.50  (5% del subtotal)
 */

import { Order } from '@/modelTypes/order';
import { PagoComision } from '@/modelTypes/pagoComision';
import { api } from '@/services/api/apiClient';
import { convertFirebaseDate } from '@/shared/utils/dateHelpers';

const DEFAULT_COMISION_PORCENTAJE = 0.50; // 50% del serviceCharge = 5% del subtotal

interface CommissionRule {
  startDate: string;
  endDate: string;
  rate: number;
}
interface CommissionConfig {
  defaultRate: number;
  rules: CommissionRule[];
}
let cachedCommissionConfig: CommissionConfig | null = null;
let commissionConfigExpiresAt = 0;
const CONFIG_CACHE_TTL_MS = 5 * 60 * 1000;

async function fetchCommissionConfig(): Promise<CommissionConfig> {
  const now = Date.now();
  if (cachedCommissionConfig && now < commissionConfigExpiresAt) return cachedCommissionConfig;

  try {
    const data = await api.get<any>('/api/settings/commissions');
    if (data) {
      cachedCommissionConfig = {
        defaultRate: typeof data.defaultRate === 'number' ? data.defaultRate : DEFAULT_COMISION_PORCENTAJE,
        rules: Array.isArray(data.rules) ? data.rules as CommissionRule[] : [],
      };
      commissionConfigExpiresAt = now + CONFIG_CACHE_TTL_MS;
      return cachedCommissionConfig;
    }
  } catch {
    console.warn('No se pudo cargar config de comisiones, usando defaults');
  }

  cachedCommissionConfig = { defaultRate: DEFAULT_COMISION_PORCENTAJE, rules: [] };
  commissionConfigExpiresAt = now + CONFIG_CACHE_TTL_MS;
  return cachedCommissionConfig;
}

function getCommissionRateForDate(date: Date, config: CommissionConfig): number {
  const dateStr = date.toISOString().slice(0, 10);
  for (const rule of config.rules) {
    if (dateStr >= rule.startDate && dateStr <= rule.endDate) return rule.rate;
  }
  return config.defaultRate;
}

export async function getOrdersPendientesComision(
  waiterId?: string,
): Promise<Order[]> {
  try {
    const params: Record<string, string> = {};
    if (waiterId) params.waiterId = waiterId;
    return await api.get<Order[]>('/api/comisiones/ordenes-pendientes', params);
  } catch {
    return [];
  }
}

export async function calcularComision(orders: Order[]): Promise<number> {
  const config = await fetchCommissionConfig();
  return orders.reduce((sum, o) => {
    const orderDate = convertFirebaseDate(o.createdAt);
    const rate = getCommissionRateForDate(orderDate, config);
    return sum + (o.serviceCharge ?? 0) * rate;
  }, 0);
}

export function calcularComisionSync(orders: Order[]): number {
  const config = cachedCommissionConfig ?? { defaultRate: DEFAULT_COMISION_PORCENTAJE, rules: [] };
  return orders.reduce((sum, o) => {
    const orderDate = convertFirebaseDate(o.createdAt);
    const rate = getCommissionRateForDate(orderDate, config);
    return sum + (o.serviceCharge ?? 0) * rate;
  }, 0);
}

export function calcularTipTotal(orders: Order[]): number {
  return orders.reduce(
    (sum, o) => sum + (o.tipAmount ?? 0),
    0,
  );
}

export async function registrarPagoDirecto(
  waiterId: string,
  waiterName: string,
  orderIds: string[],
  usuarioPago: string,
  notas?: string,
): Promise<PagoComision> {
  return api.post<PagoComision>('/api/comisiones/pagar', {
    waiterId,
    waiterName,
    orderIds,
    usuarioPago,
    notas,
  });
}

export async function getHistorialPagos(
  waiterId?: string,
): Promise<PagoComision[]> {
  try {
    const params: Record<string, string> = {};
    if (waiterId) params.waiterId = waiterId;
    return await api.get<PagoComision[]>('/api/comisiones/historial', params);
  } catch {
    return [];
  }
}
