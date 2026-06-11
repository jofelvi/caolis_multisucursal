'use client';

import React from 'react';
import SelectCustom from '@/shared/ui/selectCustom/SelectCustom';
import { ProductTypeFilter } from '@/shared/store/useProductFiltersStore';

interface ProductTypeFiltersProps {
  productTypeFilter: ProductTypeFilter;
  onProductTypeFilterChangeAction: (filter: ProductTypeFilter) => void;
}

export const ProductTypeFilters = ({
  productTypeFilter,
  onProductTypeFilterChangeAction,
}: ProductTypeFiltersProps) => {
  const typeFilterOptions = [
    { value: 'all', label: 'Todos los tipos' },
    { value: 'BASE', label: 'Base' },
    { value: 'COMPUESTO', label: 'Compuesto' },
  ];

  return (
    <SelectCustom
      id="product-type-filter"
      options={typeFilterOptions}
      value={productTypeFilter}
      onChange={(value) =>
        onProductTypeFilterChangeAction(value as ProductTypeFilter)
      }
      placeholder="Filtrar por tipo..."
      className="w-full"
    />
  );
};
