/**
 * Supplier Services using REST API
 */

import { Supplier } from '@/modelTypes/supplier';
import { Product } from '@/modelTypes/product';
import { queryDocuments, getAllDocuments, updateDocument } from './firestoreRest';

export const getActiveSuppliers = async (): Promise<Supplier[]> => {
  return await queryDocuments<Supplier>(
    'suppliers',
    'isActive',
    'EQUAL',
    true
  );
};

export const getSuppliersByProduct = async (
  productId: string,
): Promise<Supplier[]> => {
  // REST API doesn't support array-contains, so get all and filter
  const allSuppliers = await getAllDocuments<Supplier>('suppliers');
  return allSuppliers.filter(
    supplier => supplier.productIds?.includes(productId)
  );
};

// Métodos adicionales para productos
export const getProductsBySupplier = async (
  supplierId: string,
): Promise<Product[]> => {
  // REST API doesn't support array-contains, so get all and filter
  const allProducts = await getAllDocuments<Product>('products');
  return allProducts.filter(
    product => product.supplierIds?.includes(supplierId)
  );
};

// Actualizar productos cuando se elimina un proveedor
export const handleSupplierDeletion = async (supplierId: string) => {
  // Obtener todos los productos que proveía este proveedor
  const products = await getProductsBySupplier(supplierId);

  // Actualizar cada producto para eliminar este proveedor
  await Promise.all(
    products.map(async (product) => {
      const updatedSupplierIds =
        product.supplierIds?.filter((id) => id !== supplierId) || [];
      await updateDocument('products', product.id, { supplierIds: updatedSupplierIds });
    })
  );
};
