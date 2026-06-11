/**
 * Servicio para Pagos de Comision de Mesonero
 *
 * Gestiona los pagos reales entregados a los mesoneros.
 * Cada PagoComision puede cubrir una o varias LiquidacionMesonero cerradas,
 * permitiendo pagos semanales, quincenales o cuando el admin decida.
 */

import { FirestoreService } from './genericServices';
import { PagoComision } from '@/modelTypes/pagoComision';
import { LiquidacionMesonero } from '@/modelTypes/liquidacionMesonero';
import { liquidacionMesoneroService } from './liquidacionMesoneroService';

function toDate(value: Date | string | unknown): Date {
  if (value instanceof Date) return value;
  return new Date(value as string);
}

class PagoComisionService extends FirestoreService<PagoComision> {
  constructor() {
    super('pagos-comision');
  }

  /**
   * Registrar pago de comision para un mesonero, cubriendo N sesiones cerradas
   */
  async registrarPago(
    waiterId: string,
    waiterName: string,
    liquidaciones: LiquidacionMesonero[],
    usuarioPago: string,
    notas?: string,
  ): Promise<PagoComision> {
    if (liquidaciones.length === 0) {
      throw new Error('No hay sesiones pendientes para pagar');
    }

    const montoTotal = liquidaciones.reduce(
      (sum, l) => sum + (l.resumen?.comisionMesonero ?? 0),
      0,
    );

    // Calcular periodo cubierto
    const fechasApertura = liquidaciones.map((l) => toDate(l.horaApertura));
    const fechasCierre = liquidaciones
      .filter((l) => l.horaCierre)
      .map((l) => toDate(l.horaCierre!));

    const todasFechas = [...fechasApertura, ...fechasCierre];
    const periodoDesde = new Date(Math.min(...todasFechas.map((d) => d.getTime())));
    const periodoHasta = new Date(Math.max(...todasFechas.map((d) => d.getTime())));

    const pago = await this.create({
      waiterId,
      waiterName,
      liquidacionIds: liquidaciones.map((l) => l.id),
      orderIds: [],
      montoTotal,
      sesionesCubiertas: liquidaciones.length,
      periodoDesde,
      periodoHasta,
      fechaPago: new Date(),
      usuarioPago,
      notas,
      createdAt: new Date(),
    });

    // Marcar cada sesion como pagada
    const fechaPago = new Date();
    for (const liq of liquidaciones) {
      await liquidacionMesoneroService.update(liq.id, {
        comisionPagada: true,
        pagoComisionId: pago.id,
        fechaPago,
        usuarioPago,
        updatedAt: new Date(),
      });
    }

    return pago;
  }

  /**
   * Historial de pagos ordenados del mas reciente al mas antiguo
   */
  async getHistorial(limit: number = 100): Promise<PagoComision[]> {
    const all = await this.getAll();
    return all
      .sort((a, b) => {
        return toDate(b.fechaPago).getTime() - toDate(a.fechaPago).getTime();
      })
      .slice(0, limit);
  }

  /**
   * Pagos de un mesonero especifico
   */
  async getByWaiter(waiterId: string): Promise<PagoComision[]> {
    const all = await this.getAll();
    return all
      .filter((p) => p.waiterId === waiterId)
      .sort((a, b) => toDate(b.fechaPago).getTime() - toDate(a.fechaPago).getTime());
  }
}

export const pagoComisionService = new PagoComisionService();
