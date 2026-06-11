/**
 * Modelo de Pago de Comision de Mesonero
 *
 * Representa un pago real entregado al mesonero cubriendo una o varias
 * sesiones de trabajo (LiquidacionMesonero cerradas).
 *
 * Flujo:
 * 1. Admin cierra Liquidaciones (sesiones de trabajo)
 * 2. Admin acumula N sesiones sin pagar
 * 3. Admin registra un PagoComision cubriendo esas sesiones
 * 4. Cada LiquidacionMesonero cubierta recibe el pagoComisionId
 *
 * El pago puede ser semanal, quincenal o cuando el admin decida.
 */

export interface PagoComision {
  id: string;
  waiterId: string;
  waiterName: string;
  liquidacionIds: string[];    // IDs de LiquidacionMesonero cubiertas (historico)
  orderIds: string[];          // IDs de ordenes cubiertas por este pago
  montoTotal: number;          // suma de comisionMesonero
  tipTotal?: number;           // suma de propinas de las ordenes cubiertas
  sesionesCubiertas: number;   // cantidad de sesiones (historico) u ordenes
  periodoDesde: Date;          // fecha de la orden/sesion mas antigua
  periodoHasta: Date;          // fecha de la orden/sesion mas reciente
  fechaPago: Date;             // cuando se registro el pago
  usuarioPago: string;         // userId de quien registro el pago
  notas?: string;
  createdAt: Date;
  comisionPct?: number;
  descuentos?: number;
  descuentosDetalle?: string;
  montoNeto?: number;
  diasAsistidos?: number;
  bonoAsistencia?: number;
}
