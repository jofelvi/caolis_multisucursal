/**
 * Servicio para Almacén Diario using REST API
 *
 * Gestiona el inventario operacional de cada día.
 * INTEGRA con Order existente para trackear ventas.
 * REUTILIZA FirestoreService<T> genérico.
 */

import { queryDocuments } from './firestoreRest';
import {
  AlmacenDiario,
  AbrirDiaDTO,
  CerrarDiaDTO,
  VincularOrdenDTO,
  AgregarStockDiarioDTO,
  AjustarStockDTO,
  EstadoAlmacenDiario,
  StockFinalItem,
  ResumenDiario,
  MovimientoAlmacen,
  VentaDiariaRef,
  PlantillaStockDiario,
  PlantillaStockItem,
  StockActualItem,
} from '@/modelTypes/almacenDiario';
import { FirestoreService } from '@/services/firebase/genericServices';
import { orderService, productService } from '@/services/firebase/genericServices';
import { almacenGeneralService } from './almacenGeneralService';
import { format } from 'date-fns';

class AlmacenDiarioService extends FirestoreService<AlmacenDiario> {
  constructor() {
    super('almacen-diario');
  }

  /**
   * Generar ID de día basado en fecha (YYYY-MM-DD)
   */
  private generarDiaId(fecha: Date): string {
    return format(fecha, 'yyyy-MM-dd');
  }

  /**
   * Generar ID único para movimientos
   */
  private generarMovimientoId(): string {
    return `mov_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Obtener almacén diario activo (abierto)
   */
  async getAlmacenDiarioActivo(): Promise<AlmacenDiario | null> {
    try {
      const results = await queryDocuments<AlmacenDiario>(
        'almacen-diario',
        'estado',
        'EQUAL',
        'abierto' as EstadoAlmacenDiario
      );

      if (results.length === 0) return null;

      return results[0];
    } catch (error) {
      console.error('Error obteniendo almacén diario activo:', error);
      return null;
    }
  }

  /**
   * Obtener almacén diario por fecha
   */
  async getAlmacenPorFecha(fecha: Date): Promise<AlmacenDiario | null> {
    const diaId = this.generarDiaId(fecha);
    return this.getById(diaId);
  }

  /**
   * Abrir día - Crea almacén diario y transfiere stock del general
   */
  async abrirDia(dto: AbrirDiaDTO): Promise<AlmacenDiario> {
    // Verificar que no haya día abierto
    const diaActivo = await this.getAlmacenDiarioActivo();
    if (diaActivo) {
      throw new Error(
        `Ya existe un día abierto (${diaActivo.id}). Cierra el día anterior antes de abrir uno nuevo.`
      );
    }

    const diaId = this.generarDiaId(dto.fecha);

    // Verificar que no exista el día
    const diaExistente = await this.getById(diaId);
    if (diaExistente) {
      throw new Error(`El día ${diaId} ya existe`);
    }

    // Verificar si existe el almacén general, si no, inicializarlo
    let almacenGeneral = await almacenGeneralService.getAlmacenPrincipal();
    if (!almacenGeneral) {
      console.log('Almacén general no existe, inicializando...');
      almacenGeneral = await almacenGeneralService.inicializarAlmacen();

      // Agregar los productos iniciales al almacén general primero
      for (const producto of dto.productosIniciales) {
        await almacenGeneralService.agregarProducto(producto.productId, producto.cantidad);
      }
    }

    // Intentar transferir productos del almacén general (solo si hay stock)
    try {
      // Verificar que haya stock suficiente antes de transferir
      const productosConStock = dto.productosIniciales.filter(p => {
        const stockItem = almacenGeneral?.productos?.find(ag => ag.productId === p.productId);
        return stockItem && stockItem.stockDisponible >= p.cantidad;
      });

      if (productosConStock.length > 0) {
        await almacenGeneralService.transferirADiario(productosConStock);
      }
    } catch (error) {
      console.warn('No se pudo transferir del almacén general:', error);
      // Continuar sin transferencia - el stock se maneja directamente
    }

    // Crear almacén diario con stockActual inicializado igual al stockInicial
    const stockInicialItems = dto.productosIniciales.map((p) => ({
      productId: p.productId,
      cantidad: p.cantidad,
    }));

    const nuevoAlmacen: Omit<AlmacenDiario, 'id'> = {
      fecha: dto.fecha,
      estado: 'abierto',
      horaApertura: new Date(),
      stockInicial: stockInicialItems,
      stockActual: stockInicialItems.map((p) => ({ ...p })), // Copia del stock inicial
      movimientos: [],
      ventasRef: [],
      usuarioApertura: dto.usuario,
      notas: dto.notas,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    return this.createWithId(diaId, nuevoAlmacen);
  }

  /**
   * Vincular Order al almacén diario y descontar stock
   * Se llama cuando se completa una venta en el POS
   * PERMITE ventas en negativo (no bloquea si no hay stock suficiente)
   */
  async vincularOrden(dto: VincularOrdenDTO): Promise<void> {
    const almacen = await this.getById(dto.diaId);
    if (!almacen) {
      throw new Error(`Almacén diario ${dto.diaId} no existe`);
    }

    if (almacen.estado !== 'abierto') {
      throw new Error('No se pueden agregar ventas a un día cerrado');
    }

    // Obtener la orden
    const order = await orderService.getById(dto.orderId);
    if (!order) {
      throw new Error(`Order ${dto.orderId} no existe`);
    }

    // Crear referencia a la venta
    const ventaRef: VentaDiariaRef = {
      orderId: order.id,
      timestamp: new Date(),
      total: order.total,
    };

    // Descontar stock de cada producto vendido
    // PERMITE NEGATIVOS - no bloquea la venta
    const stockActualizado: StockActualItem[] = [...(almacen.stockActual || [])];

    for (const item of order.items) {
      const stockIndex = stockActualizado.findIndex(s => s.productId === item.productId);

      if (stockIndex >= 0) {
        // Producto existe en stock - descontar (puede quedar negativo)
        stockActualizado[stockIndex] = {
          ...stockActualizado[stockIndex],
          cantidad: stockActualizado[stockIndex].cantidad - item.quantity,
        };
      } else {
        // Producto NO estaba en stock inicial - agregar con cantidad negativa
        stockActualizado.push({
          productId: item.productId,
          cantidad: -item.quantity,
        });
      }
    }

    // Actualizar almacén diario con ventaRef y stock actualizado
    await this.update(dto.diaId, {
      ventasRef: [...almacen.ventasRef, ventaRef],
      stockActual: stockActualizado,
      updatedAt: new Date(),
    });

    console.log(`✅ Stock actualizado para orden ${dto.orderId}:`,
      order.items.map(i => `${i.productId}: -${i.quantity}`).join(', ')
    );
  }

  /**
   * Agregar más stock durante el día desde almacén general
   */
  async agregarStockDiario(dto: AgregarStockDiarioDTO): Promise<void> {
    const almacen = await this.getById(dto.diaId);
    if (!almacen) {
      throw new Error(`Almacén diario ${dto.diaId} no existe`);
    }

    if (almacen.estado !== 'abierto') {
      throw new Error('No se puede agregar stock a un día cerrado');
    }

    // Transferir del almacén general
    await almacenGeneralService.transferirADiario([
      { productId: dto.productId, cantidad: dto.cantidad },
    ]);

    // Registrar movimiento
    const movimiento: MovimientoAlmacen = {
      id: this.generarMovimientoId(),
      tipo: 'transferencia-entrada',
      productId: dto.productId,
      cantidad: dto.cantidad,
      timestamp: new Date(),
      motivo: dto.motivo,
      usuario: dto.usuario,
    };

    await this.update(dto.diaId, {
      movimientos: [...almacen.movimientos, movimiento],
      updatedAt: new Date(),
    });
  }

  /**
   * Ajustar stock manualmente (correcciones, devoluciones)
   */
  async ajustarStock(dto: AjustarStockDTO): Promise<void> {
    const almacen = await this.getById(dto.diaId);
    if (!almacen) {
      throw new Error(`Almacén diario ${dto.diaId} no existe`);
    }

    if (almacen.estado !== 'abierto') {
      throw new Error('No se puede ajustar stock en un día cerrado');
    }

    const movimiento: MovimientoAlmacen = {
      id: this.generarMovimientoId(),
      tipo: dto.cantidad > 0 ? 'devolucion' : 'ajuste-manual',
      productId: dto.productId,
      cantidad: dto.cantidad,
      timestamp: new Date(),
      motivo: dto.motivo,
      usuario: dto.usuario,
    };

    await this.update(dto.diaId, {
      movimientos: [...almacen.movimientos, movimiento],
      updatedAt: new Date(),
    });
  }

  /**
   * Calcular stock final para un producto específico
   */
  private async calcularStockFinalProducto(
    almacen: AlmacenDiario,
    productId: string
  ): Promise<StockFinalItem> {
    // Stock inicial
    const stockInicialItem = almacen.stockInicial.find(
      (s) => s.productId === productId
    );
    const cantidadInicial = stockInicialItem?.cantidad || 0;

    // Calcular cantidad vendida desde Orders
    let cantidadVendida = 0;
    for (const ventaRef of almacen.ventasRef) {
      const order = await orderService.getById(ventaRef.orderId);
      if (order) {
        const itemsDeProducto = order.items.filter((item) => item.productId === productId);
        cantidadVendida += itemsDeProducto.reduce((sum, item) => sum + item.quantity, 0);
      }
    }

    // Calcular ajustes desde movimientos
    const cantidadAjustada = almacen.movimientos
      .filter((m) => m.productId === productId)
      .reduce((sum, m) => sum + m.cantidad, 0);

    // Stock final
    const cantidadFinal = cantidadInicial - cantidadVendida + cantidadAjustada;

    return {
      productId,
      cantidadInicial,
      cantidadVendida,
      cantidadAjustada,
      cantidadFinal,
    };
  }

  /**
   * Calcular stock final de todos los productos
   */
  private async calcularStockFinal(almacen: AlmacenDiario): Promise<StockFinalItem[]> {
    // Obtener todos los productos únicos (de stock inicial + movimientos)
    const productIds = new Set<string>();

    almacen.stockInicial.forEach((s) => productIds.add(s.productId));
    almacen.movimientos.forEach((m) => productIds.add(m.productId));

    // Obtener products de Orders
    for (const ventaRef of almacen.ventasRef) {
      const order = await orderService.getById(ventaRef.orderId);
      if (order) {
        order.items.forEach((item) => productIds.add(item.productId));
      }
    }

    // Calcular stock final para cada producto
    const stockFinal: StockFinalItem[] = [];
    for (const productId of productIds) {
      const item = await this.calcularStockFinalProducto(almacen, productId);
      stockFinal.push(item);
    }

    return stockFinal;
  }

  /**
   * Generar resumen del día
   */
  private async generarResumen(
    almacen: AlmacenDiario,
    stockFinal: StockFinalItem[]
  ): Promise<ResumenDiario> {
    const totalProductosInicial = almacen.stockInicial.reduce(
      (sum, s) => sum + s.cantidad,
      0
    );

    const totalProductosFinal = stockFinal.reduce((sum, s) => sum + s.cantidadFinal, 0);

    const totalVentas = stockFinal.reduce((sum, s) => sum + s.cantidadVendida, 0);

    const montoTotalVentas = almacen.ventasRef.reduce((sum, v) => sum + v.total, 0);

    const numeroOrdenes = almacen.ventasRef.length;

    // Producto más vendido
    const ventasPorProducto = stockFinal
      .filter((s) => s.cantidadVendida > 0)
      .sort((a, b) => b.cantidadVendida - a.cantidadVendida);

    const productoMasVendido =
      ventasPorProducto.length > 0
        ? {
            productId: ventasPorProducto[0].productId,
            cantidad: ventasPorProducto[0].cantidadVendida,
          }
        : undefined;

    return {
      totalProductosInicial,
      totalVentas,
      totalProductosFinal,
      montoTotalVentas,
      numeroOrdenes,
      productoMasVendido,
    };
  }

  /**
   * Cerrar día - Calcula stock final y genera resumen
   */
  async cerrarDia(dto: CerrarDiaDTO): Promise<AlmacenDiario> {
    const almacen = await this.getById(dto.diaId);
    if (!almacen) {
      throw new Error(`Almacén diario ${dto.diaId} no existe`);
    }

    if (almacen.estado === 'cerrado') {
      throw new Error('El día ya está cerrado');
    }

    // Calcular stock final
    const stockFinal = await this.calcularStockFinal(almacen);

    // Generar resumen
    const resumen = await this.generarResumen(almacen, stockFinal);

    // Actualizar almacén diario
    await this.update(dto.diaId, {
      estado: 'cerrado',
      horaCierre: new Date(),
      stockFinal,
      resumen,
      usuarioCierre: dto.usuario,
      updatedAt: new Date(),
    });

    return (await this.getById(dto.diaId))!;
  }

  /**
   * Obtener historial de días (últimos N días)
   */
  async getHistorialDias(limit: number = 30): Promise<AlmacenDiario[]> {
    const allDias = await this.getAll();

    return allDias
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
      .slice(0, limit);
  }

  /**
   * Validar que se puede abrir un nuevo día
   */
  async validarAperturaDia(fecha: Date): Promise<{ valid: boolean; error?: string }> {
    // Verificar día activo
    const diaActivo = await this.getAlmacenDiarioActivo();
    if (diaActivo) {
      return {
        valid: false,
        error: `Hay un día abierto (${diaActivo.id}). Ciérralo antes de abrir uno nuevo.`,
      };
    }

    // Verificar que el día no exista
    const diaId = this.generarDiaId(fecha);
    const diaExistente = await this.getById(diaId);
    if (diaExistente) {
      return {
        valid: false,
        error: `El día ${diaId} ya existe`,
      };
    }

    return { valid: true };
  }
}

export const almacenDiarioService = new AlmacenDiarioService();

/**
 * Helper functions exportadas
 */

export async function getAlmacenDiarioActivo(): Promise<AlmacenDiario | null> {
  return almacenDiarioService.getAlmacenDiarioActivo();
}

export async function abrirDia(dto: AbrirDiaDTO): Promise<AlmacenDiario> {
  return almacenDiarioService.abrirDia(dto);
}

export async function cerrarDia(dto: CerrarDiaDTO): Promise<AlmacenDiario> {
  return almacenDiarioService.cerrarDia(dto);
}

export async function vincularOrdenADiario(orderId: string): Promise<void> {
  const diaActivo = await getAlmacenDiarioActivo();
  if (!diaActivo) {
    console.warn('No hay día activo. Venta no se registrará en almacén diario.');
    return;
  }

  return almacenDiarioService.vincularOrden({
    diaId: diaActivo.id,
    orderId,
  });
}

export async function generarReporteDiario(fecha: Date) {
  const diaId = format(fecha, 'yyyy-MM-dd');
  const almacen = await almacenDiarioService.getById(diaId);

  if (!almacen) {
    throw new Error(`No existe almacén diario para ${diaId}`);
  }

  return {
    dia: almacen,
    // Aquí se puede agregar lógica adicional de formato para PDF/Excel
  };
}

// ============================================
// Servicio de Plantillas de Stock
// ============================================

class PlantillaStockService extends FirestoreService<PlantillaStockDiario> {
  constructor() {
    super('plantillas-stock');
  }

  /**
   * Obtener la plantilla por defecto
   */
  async getPlantillaDefault(): Promise<PlantillaStockDiario | null> {
    try {
      const results = await queryDocuments<PlantillaStockDiario>(
        'plantillas-stock',
        'esDefault',
        'EQUAL',
        true
      );

      if (results.length === 0) return null;

      return results[0];
    } catch (error) {
      console.error('Error obteniendo plantilla default:', error);
      return null;
    }
  }

  /**
   * Crear o actualizar plantilla
   */
  async guardarPlantilla(
    productos: PlantillaStockItem[],
    nombre: string = 'Plantilla Principal',
    esDefault: boolean = true,
    usuario?: string
  ): Promise<PlantillaStockDiario> {
    // Si es default, quitar el flag de otras plantillas
    if (esDefault) {
      const plantillaActual = await this.getPlantillaDefault();
      if (plantillaActual) {
        await this.update(plantillaActual.id, { esDefault: false });
      }
    }

    // Buscar si ya existe una plantilla con ese nombre
    const todas = await this.getAll();
    const existente = todas.find(p => p.nombre === nombre);

    if (existente) {
      // Actualizar existente
      await this.update(existente.id, {
        productos,
        esDefault,
        updatedAt: new Date(),
      });
      return (await this.getById(existente.id))!;
    }

    // Crear nueva
    const nueva: Omit<PlantillaStockDiario, 'id'> = {
      nombre,
      productos,
      esDefault,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: usuario,
    };

    return this.create(nueva);
  }

  /**
   * Crear plantilla desde el último día cerrado
   */
  async crearPlantillaDesdeUltimoDia(): Promise<PlantillaStockDiario | null> {
    const historial = await almacenDiarioService.getHistorialDias(1);

    if (historial.length === 0) {
      return null;
    }

    const ultimoDia = historial[0];
    const productos = await productService.getAll();

    const items: PlantillaStockItem[] = ultimoDia.stockInicial.map(s => {
      const producto = productos.find(p => p.id === s.productId);
      return {
        productId: s.productId,
        productName: producto?.name || s.productId,
        cantidadDefault: s.cantidad,
        activo: true,
      };
    });

    return this.guardarPlantilla(items, 'Plantilla Principal', true);
  }
}

export const plantillaStockService = new PlantillaStockService();

/**
 * Helper para obtener plantilla default
 */
export async function getPlantillaDefault(): Promise<PlantillaStockDiario | null> {
  return plantillaStockService.getPlantillaDefault();
}

/**
 * Helper para guardar plantilla
 */
export async function guardarPlantilla(
  productos: PlantillaStockItem[],
  nombre?: string,
  esDefault?: boolean,
  usuario?: string
): Promise<PlantillaStockDiario> {
  return plantillaStockService.guardarPlantilla(productos, nombre, esDefault, usuario);
}
