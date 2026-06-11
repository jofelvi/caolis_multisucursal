import { create } from 'zustand';

export type ProductTypeFilter = 'all' | 'BASE' | 'COMPUESTO';

export interface ProductFiltersState {
  selectedCategory: string | null;
  stockFilter: 'all' | 'outOfStock' | 'lowStock';
  productTypeFilter: ProductTypeFilter;
  searchQuery: string;
  setSelectedCategory: (categoryId: string | null) => void;
  setStockFilter: (filter: 'all' | 'outOfStock' | 'lowStock') => void;
  setProductTypeFilter: (filter: ProductTypeFilter) => void;
  setSearchQuery: (query: string) => void;
  clearFilters: () => void;
}

export const useProductFiltersStore = create<ProductFiltersState>((set) => ({
  selectedCategory: null,
  stockFilter: 'all',
  productTypeFilter: 'all',
  searchQuery: '',
  setSelectedCategory: (categoryId) => set({ selectedCategory: categoryId }),
  setStockFilter: (filter) => set({ stockFilter: filter }),
  setProductTypeFilter: (filter) => set({ productTypeFilter: filter }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  clearFilters: () =>
    set({
      selectedCategory: null,
      stockFilter: 'all',
      productTypeFilter: 'all',
      searchQuery: '',
    }),
}));
