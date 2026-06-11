import { api } from './api/apiClient';
import { toSafeDate } from './dateUtils';
import { Product, ProductStationEnum } from '../types';

interface RawIngredient {
  productId: string;
  quantity: number;
  unit: string;
  wastePercentage: number;
}

interface RawProduct {
  id?: string;
  _id?: string;
  name: string;
  description?: string | null;
  price?: number;
  currency?: string;
  type?: string;
  categoryId?: string;
  supplierIds?: string[] | null;
  isActive?: boolean;
  isForSale?: boolean;
  cost?: number;
  category?: string;
  sku?: string | null;
  barcode?: string | null;
  stock?: number;
  minStock?: number | null;
  presentation?: string | null;
  presentationQuantity?: number | null;
  imageUrl?: string | null;
  ingredients?: RawIngredient[] | null;
  nivel?: number | null;
  station?: ProductStationEnum | null;
  createdAt?: string;
  updatedAt?: string;
}

const normalize = (raw: RawProduct): Product => ({
  id: String(raw.id ?? raw._id ?? ''),
  name: raw.name,
  description: raw.description ?? null,
  price: raw.price ?? 0,
  currency: raw.currency as Product['currency'],
  type: raw.type as Product['type'],
  categoryId: raw.categoryId as Product['categoryId'],
  supplierIds: raw.supplierIds ?? null,
  createdAt: toSafeDate(raw.createdAt),
  isActive: raw.isActive ?? true,
  isForSale: raw.isForSale ?? true,
  cost: raw.cost as Product['cost'],
  category: raw.category as Product['category'],
  sku: raw.sku ?? null,
  barcode: raw.barcode ?? null,
  stock: raw.stock ?? 0,
  minStock: raw.minStock ?? null,
  presentation: raw.presentation ?? null,
  presentationQuantity: raw.presentationQuantity ?? null,
  updatedAt: toSafeDate(raw.updatedAt),
  imageUrl: raw.imageUrl ?? null,
  ingredients: raw.ingredients ?? null,
  nivel: raw.nivel ?? null,
  station: (raw.station as ProductStationEnum | null) ?? null,
});

const sortByName = (a: Product, b: Product) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

export const productService = {
  async getByCategory(categoryId: string): Promise<Product[]> {
    const list = await api.get<RawProduct[]>('/api/products', { categoryId });
    return list
      .map(normalize)
      .filter((p) => p.isActive && p.isForSale)
      .sort(sortByName);
  },

  async getActiveProducts(): Promise<Product[]> {
    const list = await api.get<RawProduct[]>('/api/products');
    return list
      .map(normalize)
      .filter((p) => p.isActive && p.isForSale)
      .sort(sortByName);
  },

  async getById(id: string): Promise<Product | null> {
    try {
      const raw = await api.get<RawProduct>(`/api/products/${id}`);
      return normalize(raw);
    } catch {
      return null;
    }
  },
};
