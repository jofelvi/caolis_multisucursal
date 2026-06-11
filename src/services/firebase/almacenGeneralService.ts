/**
 * Servicio para Almacén General using REST API
 *
 * Gestiona el stock principal de productos.
 * REUTILIZA FirestoreService<T> genérico del proyecto.
 */

import { AlmacenGeneral, AlmacenGeneralProducto } from '@/modelTypes/almacenGeneral';
import { FirestoreService, productService } from '@/services/firebase/genericServices';

// ID único del almacén general (puede ser un solo documento "main")
export const ALMACEN_GENERAL_ID = 'main';

// Instancia del servicio genérico
class AlmacenGeneralService extends FirestoreService<AlmacenGeneral> {
  constructor() {
    super('almacen-general');
  }

  /**
   * Obtener el almacén general principal
   */
  async getAlmacenPrincipal(): Promise<AlmacenGeneral | null> {
    return this.getById(ALMACEN_GENERAL_ID);
  }

  /**
   * Inicializar almacén general si no existe
   */
  async inicializarAlmacen(): Promise<AlmacenGeneral> {
    const existente = await this.getAlmacenPrincipal();
    if (existente) return existente;

    const nuevo: Omit<AlmacenGeneral, 'id'> = {
      productos: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.createWithId(ALMACEN_GENERAL_ID, nuevo);
  }

  /**
   * Agregar producto al almacén general
   */
  async agregarProducto(
    productId: string,
    cantidad: number,
    ubicacion?: string
  ): Promise<void> {
    const almacen = await this.getAlmacenPrincipal();
    if (!almacen) {
      throw new Error('Almacén general no inicializado');
    }

    const productoExistente = almacen.productos.find(
      (p) => p.productId === productId
    );

    if (productoExistente) {
      // Actualizar cantidad
      const productosActualizados = almacen.productos.map((p) =>
        p.productId === productId
          ? {
              ...p,
              stockDisponible: p.stockDisponible + cantidad,
              fechaUltimaActualizacion: new Date(),
            }
          : p
      );

      await this.update(ALMACEN_GENERAL_ID, {
        productos: productosActualizados,
        updatedAt: new Date(),
      });
    } else {
      // Agregar nuevo
      const nuevoProducto: AlmacenGeneralProducto = {
        productId,
        stockDisponible: cantidad,
        ubicacion,
        fechaUltimaActualizacion: new Date(),
      };

      await this.update(ALMACEN_GENERAL_ID, {
        productos: [...almacen.productos, nuevoProducto],
        updatedAt: new Date(),
      });
    }
  }

  /**
   * Obtener stock disponible de un producto en el almacén general
   */
  async getStockDisponible(productId: string): Promise<number> {
    const almacen = await this.getAlmacenPrincipal();
    if (!almacen) return 0;

    const producto = almacen.productos.find((p) => p.productId === productId);
    return producto?.stockDisponible || 0;
  }

  /**
   * Transferir productos del almacén general al diario
   * Nota: Sin transacciones en REST API, se hace secuencialmente
   */
  async transferirADiario(
    productosATransferir: { productId: string; cantidad: number }[]
  ): Promise<void> {
    const almacen = await this.getAlmacenPrincipal();

    if (!almacen) {
      throw new Error('Almacén general no existe');
    }

    // Verificar stock suficiente para todos los productos
    for (const item of productosATransferir) {
      const producto = almacen.productos.find(
        (p) => p.productId === item.productId
      );

      if (!producto) {
        throw new Error(`Producto ${item.productId} no existe en almacén general`);
      }

      if (producto.stockDisponible < item.cantidad) {
        throw new Error(
          `Stock insuficiente para producto ${item.productId}. ` +
          `Disponible: ${producto.stockDisponible}, Solicitado: ${item.cantidad}`
        );
      }
    }

    // Descontar stock
    const productosActualizados = almacen.productos.map((p) => {
      const transferencia = productosATransferir.find(
        (t) => t.productId === p.productId
      );

      if (transferencia) {
        return {
          ...p,
          stockDisponible: p.stockDisponible - transferencia.cantidad,
          fechaUltimaActualizacion: new Date(),
        };
      }

      return p;
    });

    await this.update(ALMACEN_GENERAL_ID, {
      productos: productosActualizados,
      updatedAt: new Date(),
    });
  }

  /**
   * Sincronizar stock del almacén general con Product.stock
   * Útil para mantener consistencia con el modelo Product existente
   */
  async sincronizarConProducts(): Promise<void> {
    const almacen = await this.getAlmacenPrincipal();
    if (!almacen) return;

    for (const item of almacen.productos) {
      const product = await productService.getById(item.productId);
      if (product) {
        await productService.update(item.productId, {
          stock: item.stockDisponible,
        });
      }
    }
  }
}

export const almacenGeneralService = new AlmacenGeneralService();

/**
 * Helper functions exportadas
 */

export async function getStockDisponibleGeneral(productId: string): Promise<number> {
  return almacenGeneralService.getStockDisponible(productId);
}

export async function transferirProductoADiario(
  productId: string,
  cantidad: number
): Promise<void> {
  return almacenGeneralService.transferirADiario([{ productId, cantidad }]);
}
