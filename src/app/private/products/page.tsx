// app/products/page.tsx
'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { FiPackage, FiPlus, FiSearch, FiX } from 'react-icons/fi';
import { Calculator, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react';
import { useProducts, useDeleteProduct, useUpdateProduct, productKeys } from '@/hooks/useProducts';
import { api } from '@/services/api/apiClient';
import { useCategories } from '@/hooks/useCategories';
import { useQueryClient } from '@tanstack/react-query';
import { Product } from '@/modelTypes/product';
import { DeleteConfirmationModal } from '@/features/categories/DeleteConfirmationModal';
import { Button } from '@/components/shared/button/Button';
import { EntityGrid } from '@/components/shared/EntityGrid/EntityGrid';
import { EmptyState } from '@/components/shared/EmptyState/EmptyState';
import { Category } from '@/modelTypes/category';
import '@/features/products/producs.css';
import { OrderGridSkeleton } from '@/features/purchaseOrders/order-skeleton';
import { PRIVATE_ROUTES, ProductTypeEnum } from '@/shared';
import { useProductFiltersStore } from '@/shared/store/useProductFiltersStore';
import { calculateMixedProductCost } from '@/features/products/productsUtils';
import { CategoryFilterCards } from '@/features/products/components/CategoryFilterCards';
import { StockFilters } from '@/features/products/components/StockFilters';
import { ProductTypeFilters } from '@/features/products/components/ProductTypeFilters';
import { ProductsTable } from '@/features/products/ProductsTable';
import { useToast } from '@/shared/hooks/useToast';

type ViewMode = 'grid' | 'table';

const VIEW_MODE_KEY = 'products-view-mode';
const PAGE_SIZE_TABLE = 20;
const PAGE_SIZE_GRID = 24;

export default function ProductsPage() {
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [recalculating, setRecalculating] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem(VIEW_MODE_KEY) as ViewMode) || 'grid';
    }
    return 'grid';
  });
  const toast = useToast();
  const qc = useQueryClient();
  const { data: categories = [], isLoading } = useCategories();
  const { data: products = [] } = useProducts();
  const deleteProduct = useDeleteProduct();
  const updateProduct = useUpdateProduct();

  const {
    selectedCategory,
    stockFilter,
    productTypeFilter,
    searchQuery,
    setSelectedCategory,
    setStockFilter,
    setProductTypeFilter,
    setSearchQuery,
    clearFilters,
  } = useProductFiltersStore();

  const hasActiveFilters =
    selectedCategory !== null ||
    stockFilter !== 'all' ||
    productTypeFilter !== 'all' ||
    searchQuery.length > 0;

  // Filtrar y ordenar productos por categoría, stock y búsqueda
  const filteredProducts = products
    .filter((product) => {
      // Filtro por categoría
      const matchesCategory =
        !selectedCategory || product.categoryId === selectedCategory;

      // Filtro por stock
      let matchesStock = true;
      if (stockFilter === 'outOfStock') {
        matchesStock = product.stock === 0;
      } else if (stockFilter === 'lowStock') {
        const minStock = product.minStock || 5;
        matchesStock = product.stock > 0 && product.stock <= minStock;
      }

      // Filtro por tipo de producto
      const matchesType =
        productTypeFilter === 'all' || product.type === productTypeFilter;

      // Filtro por búsqueda
      let matchesSearch = true;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        matchesSearch =
          product.name.toLowerCase().includes(query) ||
          (product.description?.toLowerCase().includes(query) ?? false);
      }

      return matchesCategory && matchesStock && matchesType && matchesSearch;
    })
    .sort((a, b) => {
      // Si hay categoría seleccionada, ordenar solo por nivel
      if (selectedCategory) {
        const nivelA = a.nivel ?? 999;
        const nivelB = b.nivel ?? 999;
        return nivelA - nivelB;
      }

      // Si no hay categoría seleccionada, ordenar por categoría y luego por nivel
      if (a.categoryId !== b.categoryId) {
        return a.categoryId.localeCompare(b.categoryId);
      }

      const nivelA = a.nivel ?? 999;
      const nivelB = b.nivel ?? 999;
      return nivelA - nivelB;
    });

  // Paginación
  const pageSize = viewMode === 'table' ? PAGE_SIZE_TABLE : PAGE_SIZE_GRID;
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredProducts, safePage, pageSize],
  );

  // Reset página al cambiar filtros o vista
  const resetPage = () => setCurrentPage(1);

  const handleDeleteClick = (product: Product) => {
    setProductToDelete(product);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (productToDelete) {
      try {
        await deleteProduct.mutateAsync(productToDelete.id);
        setDeleteModalOpen(false);
      } catch {
        // Error deleting product - consider showing user feedback
        // The delete modal will remain open for user to retry
      } finally {
        setProductToDelete(null);
      }
    }
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem(VIEW_MODE_KEY, mode);
    resetPage();
  };

  const handleProductUpdate = async (
    id: string,
    updates: Partial<Product>,
  ) => {
    // Optimistic update: actualizar cache local inmediatamente
    const queryKey = productKeys.list(undefined);
    const previousProducts = qc.getQueryData<Product[]>(queryKey);

    qc.setQueryData<Product[]>(queryKey, (old) =>
      old?.map((p) => (p.id === id ? { ...p, ...updates } : p)),
    );

    try {
      await api.patch(`/api/products/${id}`, updates);
    } catch {
      // Revertir si falla
      qc.setQueryData(queryKey, previousProducts);
      toast.error({
        title: 'Error',
        description: 'No se pudo actualizar el producto',
      });
    }
  };

  const handleRecalculateCosts = async () => {
    setRecalculating(true);
    try {
      const mixedProducts = products.filter(
        (p) => p.type === ProductTypeEnum.MIXED && p.ingredients && p.ingredients.length > 0,
      );

      let updatedCount = 0;
      for (const mixed of mixedProducts) {
        const newCost = calculateMixedProductCost(mixed.ingredients!, products);
        if (Math.abs(newCost - (mixed.cost || 0)) > 0.001) {
          await updateProduct.mutateAsync({ id: mixed.id, data: { cost: newCost, updatedAt: new Date() } as Partial<Product> });
          updatedCount++;
        }
      }

      if (updatedCount > 0) {
        await qc.invalidateQueries({ queryKey: ['products', 'list', undefined] });
        toast.success({
          title: 'Costos recalculados',
          description: `Se actualizaron ${updatedCount} producto${updatedCount !== 1 ? 's' : ''} mixto${updatedCount !== 1 ? 's' : ''}`,
        });
      } else {
        toast.success({
          title: 'Costos correctos',
          description: 'Todos los costos ya estaban actualizados',
        });
      }
    } catch {
      toast.error({
        title: 'Error',
        description: 'No se pudieron recalcular los costos',
      });
    } finally {
      setRecalculating(false);
    }
  };

  if (isLoading) {
    return <OrderGridSkeleton />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <DeleteConfirmationModal
        isOpen={deleteModalOpen}
        onCloseAction={() => setDeleteModalOpen(false)}
        onConfirmAction={confirmDelete}
        title={`¿Eliminar producto ${productToDelete?.name}?`}
        description="Esta acción no se puede deshacer. Todos los datos relacionados con este producto se perderán permanentemente."
        isLoading={deleteProduct.isPending}
      />

      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4 sm:py-6">
        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center shrink-0">
              <FiPackage className="text-brand w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold text-content">Productos</h1>
              <p className="text-dim text-xs">
                {filteredProducts.length} {filteredProducts.length === 1 ? 'producto' : 'productos'}
                {hasActiveFilters ? ' (filtrados)' : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center bg-elevated rounded-lg p-0.5">
                <button
                  onClick={() => handleViewModeChange('grid')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-surface text-brand shadow-sm' : 'text-dim'}`}
                  title="Vista grilla"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleViewModeChange('table')}
                  className={`p-1.5 rounded-md transition-colors ${viewMode === 'table' ? 'bg-surface text-brand shadow-sm' : 'text-dim'}`}
                  title="Vista tabla"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={handleRecalculateCosts}
                disabled={recalculating}
                className="h-8"
              >
                <Calculator className={`w-3.5 h-3.5 sm:mr-1.5 ${recalculating ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{recalculating ? 'Recalculando...' : 'Recalcular'}</span>
              </Button>
              <Link href={PRIVATE_ROUTES.PRODUCTS_NEW}>
                <Button size="sm" className="h-8">
                  <FiPlus className="w-3.5 h-3.5 sm:mr-1.5" />
                  <span className="hidden sm:inline">Nuevo Producto</span>
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3 mb-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          {/* Buscador */}
          <div className="relative flex-1">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dim" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar productos..."
              className="w-full pl-9 pr-8 py-1.5 text-sm border border-line rounded-lg bg-page text-content placeholder:text-dim focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-dim hover:text-dim"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filtro de tipo */}
          <div className="w-full sm:w-48">
            <ProductTypeFilters
              productTypeFilter={productTypeFilter}
              onProductTypeFilterChangeAction={setProductTypeFilter}
            />
          </div>

          {/* Filtro de stock */}
          <div className="w-full sm:w-56">
            <StockFilters
              stockFilter={stockFilter}
              onStockFilterChangeAction={setStockFilter}
            />
          </div>

          {/* Limpiar filtros */}
          {hasActiveFilters && (
            <Button
              onClick={clearFilters}
              variant="ghost"
              size="sm"
              className="flex items-center gap-2 text-sm text-dim hover:text-content hover:bg-elevated whitespace-nowrap"
            >
              <FiX className="w-4 h-4" />
              Limpiar
            </Button>
          )}
          </div>
        </div>

        {/* Filtro de categorías */}
        <CategoryFilterCards
          categories={categories}
          products={products}
          selectedCategory={selectedCategory}
          onCategorySelectAction={setSelectedCategory}
        />

        {/* Products Grid / Table */}
        <div className="bg-surface rounded-xl shadow-sm border border-line p-4 sm:p-6">
          {filteredProducts.length === 0 ? (
            <EmptyState
              title={
                hasActiveFilters
                  ? 'No se encontraron productos'
                  : 'No hay productos'
              }
              description={
                hasActiveFilters
                  ? 'No se encontraron productos con los filtros aplicados. Intenta con otros filtros o crea un nuevo producto.'
                  : 'Comienza creando tu primer producto para gestionar tu inventario.'
              }
              actionLabel={
                hasActiveFilters
                  ? 'Limpiar filtros'
                  : 'Crear Primer Producto'
              }
              actionHref={
                hasActiveFilters
                  ? PRIVATE_ROUTES.PRODUCTS
                  : PRIVATE_ROUTES.PRODUCTS_NEW
              }
              actionIcon={<FiPlus className="w-4 h-4" />}
              icon={<FiPackage className="w-12 h-12 text-dim" />}
            />
          ) : viewMode === 'table' ? (
            <ProductsTable
              products={paginatedProducts}
              categories={categories}
              onDelete={handleDeleteClick}
              onProductUpdate={handleProductUpdate}
            />
          ) : (
            <EntityGrid<Product>
              items={paginatedProducts}
              getDetailPath={(id) => PRIVATE_ROUTES.PRODUCTS_DETAILS(id)}
              imageKey="imageUrl"
              nameKey="name"
              descriptionKey="description"
              statusKey="isActive"
              statusLabels={{
                true: 'Disponible',
                false: 'Inactivo',
              }}
              statusColors={{
                true: 'bg-ok/15 text-ok border-ok/20',
                false: 'bg-danger/15 text-danger border-danger/20',
              }}
              onDelete={handleDeleteClick}
              emptyState={<></>}
            />
          )}

          {/* Paginación */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 mt-4 border-t border-line">
              <p className="text-xs text-dim">
                {(safePage - 1) * pageSize + 1}-{Math.min(safePage * pageSize, filteredProducts.length)} de {filteredProducts.length} productos
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                  disabled={safePage <= 1}
                  className="h-8 w-8 p-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                  .reduce<(number | string)[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('...');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, idx) =>
                    typeof p === 'string' ? (
                      <span key={`dots-${idx}`} className="px-1 text-xs text-dim">...</span>
                    ) : (
                      <Button
                        key={p}
                        variant={safePage === p ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setCurrentPage(p)}
                        className="h-8 w-8 p-0 text-xs"
                      >
                        {p}
                      </Button>
                    ),
                  )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
                  disabled={safePage >= totalPages}
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
