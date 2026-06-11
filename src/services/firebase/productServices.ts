/**
 * Product Services using REST API
 */

import { Product } from '@/modelTypes/product';
import { queryDocuments, getAllDocuments, updateDocument } from './firestoreRest';
import { supplierService } from './genericServices';
import { getSuppliersByProduct } from './supplierServices';

export const getProductsBySupplier = async (
  supplierId: string,
): Promise<Product[]> => {
  // REST API doesn't support array-contains, so get all and filter
  const allProducts = await getAllDocuments<Product>('products');
  return allProducts.filter(
    product => product.supplierIds?.includes(supplierId)
  );
};

export const getActiveProducts = async (): Promise<Product[]> => {
  const products = await queryDocuments<Product>(
    'products',
    'isActive',
    'EQUAL',
    true
  );

  // Ordenar por nivel (menor nivel = mayor prioridad)
  return products.sort((a, b) => {
    const nivelA = a.nivel ?? 999;
    const nivelB = b.nivel ?? 999;
    return nivelA - nivelB;
  });
};

export const handleProductDeletion = async (productId: string) => {
  // Obtener todos los proveedores que tenían este producto
  const suppliers = await getSuppliersByProduct(productId);

  // Actualizar cada proveedor para eliminar este producto
  await Promise.all(
    suppliers.map(async (supplier) => {
      const updatedProductIds =
        supplier.productIds?.filter((id) => id !== productId) || [];
      await updateDocument('suppliers', supplier.id, { productIds: updatedProductIds });
    })
  );
};

// Función para agregar un producto a un proveedor
export const addProductToSupplier = async (
  supplierId: string,
  productId: string,
) => {
  const supplier = await supplierService.getById(supplierId);
  if (!supplier) return;

  const updatedProductIds = [...(supplier.productIds || []), productId];
  await supplierService.update(supplierId, { productIds: updatedProductIds });
};

// Función para quitar un producto de un proveedor
export const removeProductFromSupplier = async (
  supplierId: string,
  productId: string,
) => {
  const supplier = await supplierService.getById(supplierId);
  if (!supplier) return;

  const updatedProductIds =
    supplier.productIds?.filter((id) => id !== productId) || [];
  await supplierService.update(supplierId, { productIds: updatedProductIds });
};

export const getProductsByCategory = async (
  categoryId: string,
): Promise<Product[]> => {
  try {
    const products = await queryDocuments<Product>(
      'products',
      'categoryId',
      'EQUAL',
      categoryId
    );

    // Filtrar solo activos y para venta
    const activeProducts = products.filter(p => p.isActive);

    // Ordenar por nivel (menor nivel = mayor prioridad)
    return activeProducts.sort((a, b) => {
      const nivelA = a.nivel ?? 999;
      const nivelB = b.nivel ?? 999;
      return nivelA - nivelB;
    });
  } catch {
    return [];
  }
};
