'use client';
import ProductForm from '@/features/products/ProductForm';
import { PRIVATE_ROUTES } from '@/shared';
import Link from 'next/link';
import { Button } from '@/components/shared/button/Button';
import { ArrowLeft, Package } from 'lucide-react';

export default function NewProductPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="w-full max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3">
          <div className="flex items-center gap-3">
            <Link href={PRIVATE_ROUTES.PRODUCTS}>
              <Button variant="ghost" size="sm" className="shrink-0 px-2">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center shrink-0">
              <Package className="h-4 w-4 text-brand" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold text-content">Nuevo Producto</h1>
              <p className="text-dim text-xs">Agrega un nuevo producto al catalogo</p>
            </div>
          </div>
        </div>

        <ProductForm isNew />
      </div>
    </div>
  );
}
