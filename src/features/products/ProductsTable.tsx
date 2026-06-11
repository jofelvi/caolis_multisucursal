'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from '@/shared/ui/AppLink/AppLink';
import { FiPackage, FiTrash2 } from 'react-icons/fi';
import { Eye, Pencil, Loader2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/shared/badge/badge';
import { Button } from '@/components/shared/button/Button';
import { PRIVATE_ROUTES } from '@/shared';
import { ProductTypeEnum } from '@/shared/types/enumShared';
import { Product } from '@/modelTypes/product';
import { Category } from '@/modelTypes/category';

interface ProductsTableProps {
  products: Product[];
  categories: Category[];
  onDelete: (product: Product) => void;
  onProductUpdate: (id: string, updates: Partial<Product>) => Promise<void>;
}

function getStockIndicator(product: Product): {
  label: string;
  variant: 'destructive' | 'warning' | 'success';
} {
  if (product.stock === 0) {
    return { label: 'Sin stock', variant: 'destructive' };
  }
  const minStock = product.minStock ?? 5;
  if (product.stock <= minStock) {
    return { label: 'Bajo', variant: 'warning' };
  }
  return { label: 'OK', variant: 'success' };
}

function getMarginPercent(price: number, cost: number): number {
  if (price === 0) return 0;
  return ((price - cost) / price) * 100;
}

export function ProductsTable({
  products,
  categories,
  onDelete,
  onProductUpdate,
}: ProductsTableProps) {
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const handleToggle = async (
    product: Product,
    field: 'isActive' | 'isForSale',
    value: boolean,
  ) => {
    setUpdatingKey(`${product.id}:${field}`);
    try {
      await onProductUpdate(product.id, { [field]: value });
    } finally {
      setUpdatingKey(null);
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs text-dim uppercase bg-elevated border-b border-line">
          <tr>
            <th className="px-3 py-3">Imagen</th>
            <th className="px-3 py-3">Nombre</th>
            <th className="px-3 py-3">Categoría</th>
            <th className="px-3 py-3">Precio</th>
            <th className="px-3 py-3">Stock</th>
            <th className="px-3 py-3">Tipo</th>
            <th className="px-3 py-3">Activo</th>
            <th className="px-3 py-3">En Venta</th>
            <th className="px-3 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {products.map((product) => {
            const stockInfo = getStockIndicator(product);
            const categoryName = categoryMap.get(product.categoryId) ?? '—';
            const isUpdatingActive = updatingKey === `${product.id}:isActive`;
            const isUpdatingForSale = updatingKey === `${product.id}:isForSale`;
            const hasCost =
              product.cost !== undefined && product.cost !== null && product.cost > 0;
            const margin = hasCost
              ? getMarginPercent(product.price, product.cost!)
              : null;

            return (
              <tr
                key={product.id}
                className="hover:bg-elevated transition-colors"
              >
                {/* Imagen */}
                <td className="px-3 py-2">
                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-elevated flex items-center justify-center flex-shrink-0">
                    {product.imageUrl ? (
                      <Image
                        src={product.imageUrl}
                        alt={product.name}
                        width={40}
                        height={40}
                        className="object-cover w-full h-full"
                      />
                    ) : (
                      <FiPackage className="w-5 h-5 text-dim" />
                    )}
                  </div>
                </td>

                {/* Nombre + descripcion */}
                <td className="px-3 py-2 max-w-[200px]">
                  <div className="font-medium text-content truncate">
                    {product.name}
                  </div>
                  {product.description && (
                    <div className="text-xs text-dim truncate">
                      {product.description}
                    </div>
                  )}
                </td>

                {/* Categoria */}
                <td className="px-3 py-2">
                  <Badge variant="secondary" className="whitespace-nowrap">
                    {categoryName}
                  </Badge>
                </td>

                {/* Precio + margen */}
                <td className="px-3 py-2">
                  <div className="font-medium text-content">
                    ${product.price.toFixed(2)}
                  </div>
                  {hasCost && margin !== null && (
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-xs text-dim">
                        C: ${product.cost!.toFixed(2)}
                      </span>
                      <Badge
                        variant={margin >= 0 ? 'success' : 'destructive'}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {margin >= 0 ? '+' : ''}
                        {margin.toFixed(0)}%
                      </Badge>
                    </div>
                  )}
                </td>

                {/* Stock */}
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-content">
                      {product.stock}
                    </span>
                    <Badge variant={stockInfo.variant} className="text-[10px] px-1.5 py-0">
                      {stockInfo.label}
                    </Badge>
                  </div>
                </td>

                {/* Tipo */}
                <td className="px-3 py-2">
                  <Badge
                    variant={
                      product.type === ProductTypeEnum.BASE ? 'info' : 'warning'
                    }
                  >
                    {product.type === ProductTypeEnum.BASE ? 'Base' : 'Compuesto'}
                  </Badge>
                </td>

                {/* Activo */}
                <td className="px-3 py-2">
                  {isUpdatingActive ? (
                    <Loader2 className="w-4 h-4 animate-spin text-dim" />
                  ) : (
                    <Switch
                      checked={product.isActive}
                      onCheckedChange={(checked) =>
                        handleToggle(product, 'isActive', checked)
                      }
                    />
                  )}
                </td>

                {/* En Venta */}
                <td className="px-3 py-2">
                  {isUpdatingForSale ? (
                    <Loader2 className="w-4 h-4 animate-spin text-dim" />
                  ) : (
                    <Switch
                      checked={product.isForSale}
                      onCheckedChange={(checked) =>
                        handleToggle(product, 'isForSale', checked)
                      }
                    />
                  )}
                </td>

                {/* Acciones */}
                <td className="px-3 py-2">
                  <div className="flex items-center justify-end gap-1">
                    <Link href={PRIVATE_ROUTES.PRODUCTS_DETAILS(product.id)}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 h-auto text-dim hover:text-brand"
                        title="Ver detalle"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Link href={PRIVATE_ROUTES.PRODUCTS_EDIT(product.id)}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 h-auto text-dim hover:text-brand"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="p-1.5 h-auto text-dim hover:text-danger"
                      title="Eliminar"
                      onClick={() => onDelete(product)}
                    >
                      <FiTrash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
