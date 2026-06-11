/**
 * Servicio para Liquidaciones de Mesonero using REST API
 *
 * Gestiona las liquidaciones (sesiones de trabajo) de mesoneros.
 * Patron basado en almacenDiarioService.ts.
 *
 * Regla de negocio:
 * - serviceCharge = subtotal * 0.10
 * - comisionMesonero = serviceCharge * 0.50  (= 5% del subtotal)
 * - participacionRestaurante = serviceCharge * 0.50
 */

import { queryDocuments } from './firestoreRest';
import {
  LiquidacionMesonero,
  EstadoLiquidacion,
  OrdenLiquidacionRef,
  ResumenLiquidacion,
} from '@/modelTypes/liquidacionMesonero';
import { Order } from '@/modelTypes/order';
import { FirestoreService, orderService } from '@/services/firebase/genericServices';
import { PaymentStatusEnum } from '@/shared/types/enumShared';

class LiquidacionMesoneroService extends FirestoreService<LiquidacionMesonero> {
  constructor() {
    super('liquidaciones-mesonero');
  }

  /**
   * Obtener liquidacion activa (abierta) para un mesonero especifico
   */
  async getLiquidacionActiva(waiterId: string): Promise<LiquidacionMesonero | null> {
    try {
      const results = await queryDocuments<LiquidacionMesonero>(
        'liquidaciones-mesonero',
        'waiterId',
        'EQUAL',
        waiterId
      );

      const abiertas = results.filter(
        (l) => l.estado === ('abierta' as EstadoLiquidacion)
      );

      if (abiertas.length === 0) return null;
      return abiertas[0];
    } catch (error) {
      console.error('Error obteniendo liquidacion activa:', error);
      return null;
    }
  }

  /**
   * Obtener todas las liquidaciones abiertas (cualquier mesonero)
   */
  async getLiquidacionesAbiertas(): Promise<LiquidacionMesonero[]> {
    try {
      const results = await queryDocuments<LiquidacionMesonero>(
        'liquidaciones-mesonero',
        'estado',
        'EQUAL',
        'abierta' as EstadoLiquidacion
      );
      return results;
    } catch (error) {
      console.error('Error obteniendo liquidaciones abiertas:', error);
      return [];
    }
  }

  /**
   * Abrir liquidacion para un mesonero
   */
  async abrirLiquidacion(
    waiterId: string,
    waiterName: string,
    usuarioApertura: string,
    notas?: string
  ): Promise<LiquidacionMesonero> {
    // Verificar que no haya liquidacion abierta para este mesonero
    const activa = await this.getLiquidacionActiva(waiterId);
    if (activa) {
      throw new Error(
        `Ya existe una liquidacion abierta para ${waiterName} (ID: ${activa.id}). Cierra la anterior primero.`
      );
    }

    const nuevaLiquidacion: Omit<LiquidacionMesonero, 'id'> = {
      waiterId,
      waiterName,
      estado: 'abierta',
      horaApertura: new Date(),
      ordenesRef: [],
      usuarioApertura,
      notas,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.create(nuevaLiquidacion);
  }

  /**
   * Vincular una orden pagada a la liquidacion activa del mesonero
   */
  async vincularOrden(liquidacionId: string, order: Order): Promise<void> {
    const liquidacion = await this.getById(liquidacionId);
    if (!liquidacion) {
      throw new Error(`Liquidacion ${liquidacionId} no existe`);
    }

    if (liquidacion.estado !== 'abierta') {
      throw new Error('No se pueden vincular ordenes a una liquidacion cerrada');
    }

    const ordenRef: OrdenLiquidacionRef = {
      orderId: order.id,
      subtotal: order.subtotal,
      serviceCharge: order.serviceCharge || 0,
      timestamp: new Date(),
    };

    await this.update(liquidacionId, {
      ordenesRef: [...liquidacion.ordenesRef, ordenRef],
      updatedAt: new Date(),
    });

    // Actualizar la orden con el liquidacionId
    await orderService.update(order.id, {
      liquidacionId,
    });
  }

  /**
   * Generar resumen de liquidacion
   */
  private generarResumen(ordenesRef: OrdenLiquidacionRef[]): ResumenLiquidacion {
    const totalOrdenes = ordenesRef.length;
    const totalSubtotal = ordenesRef.reduce((sum, o) => sum + o.subtotal, 0);
    const totalServiceCharge = ordenesRef.reduce((sum, o) => sum + o.serviceCharge, 0);
    const comisionMesonero = totalServiceCharge * 0.50;
    const participacionRestaurante = totalServiceCharge * 0.50;

    return {
      totalOrdenes,
      totalSubtotal,
      totalServiceCharge,
      comisionMesonero,
      participacionRestaurante,
    };
  }

  /**
   * Cerrar liquidacion — calcula resumen final
   */
  async cerrarLiquidacion(
    liquidacionId: string,
    usuarioCierre: string
  ): Promise<LiquidacionMesonero> {
    const liquidacion = await this.getById(liquidacionId);
    if (!liquidacion) {
      throw new Error(`Liquidacion ${liquidacionId} no existe`);
    }

    if (liquidacion.estado === 'cerrada') {
      throw new Error('La liquidacion ya esta cerrada');
    }

    const resumen = this.generarResumen(liquidacion.ordenesRef);

    await this.update(liquidacionId, {
      estado: 'cerrada',
      horaCierre: new Date(),
      resumen,
      usuarioCierre,
      updatedAt: new Date(),
    });

    return (await this.getById(liquidacionId))!;
  }

  /**
   * Registrar pago de comision al mesonero
   */
  async marcarComisionPagada(
    liquidacionId: string,
    usuarioPago: string
  ): Promise<void> {
    const liquidacion = await this.getById(liquidacionId);
    if (!liquidacion) {
      throw new Error(`Liquidacion ${liquidacionId} no existe`);
    }
    if (liquidacion.estado !== 'cerrada') {
      throw new Error('Solo se puede registrar pago en liquidaciones cerradas');
    }
    if (liquidacion.comisionPagada) {
      throw new Error('La comision ya fue registrada como pagada');
    }
    await this.update(liquidacionId, {
      comisionPagada: true,
      fechaPago: new Date(),
      usuarioPago,
      updatedAt: new Date(),
    });
  }

  /**
   * Obtener historial de liquidaciones (ultimas N)
   */
  async getHistorial(limit: number = 30): Promise<LiquidacionMesonero[]> {
    const todas = await this.getAll();

    return todas
      .sort((a, b) => {
        const dateA = a.horaApertura instanceof Date ? a.horaApertura.getTime() : new Date(a.horaApertura as unknown as string).getTime();
        const dateB = b.horaApertura instanceof Date ? b.horaApertura.getTime() : new Date(b.horaApertura as unknown as string).getTime();
        return dateB - dateA;
      })
      .slice(0, limit);
  }
}

export const liquidacionMesoneroService = new LiquidacionMesoneroService();

/**
 * Helper: obtener ordenes pagadas de un mesonero sin liquidacion asignada
 */
export async function getUnsettledOrdersByWaiter(waiterId: string): Promise<Order[]> {
  try {
    const results = await queryDocuments<Order>(
      'orders',
      'waiterId',
      'EQUAL',
      waiterId
    );

    return results.filter(
      (order) =>
        order.paymentStatus === PaymentStatusEnum.PAID && !order.liquidacionId
    );
  } catch (error) {
    console.error('Error obteniendo ordenes sin liquidar:', error);
    return [];
  }
}

/**
 * Helper: vincular orden a liquidacion activa del mesonero (si existe)
 */
export async function vincularOrdenALiquidacion(order: Order): Promise<void> {
  if (!order.waiterId) return;

  const liquidacionActiva = await liquidacionMesoneroService.getLiquidacionActiva(order.waiterId);
  if (!liquidacionActiva) {
    console.warn('No hay liquidacion activa para el mesonero. La orden no se vinculara.');
    return;
  }

  await liquidacionMesoneroService.vincularOrden(liquidacionActiva.id, order);
  console.log(`Orden ${order.id} vinculada a liquidacion ${liquidacionActiva.id}`);
}
