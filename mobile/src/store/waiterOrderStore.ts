import { create } from 'zustand';
import { Product, CartItem, ZoneSectorEnum } from '../types';

interface WaiterOrderState {
  tableId: string;
  tableName: string;
  sector: ZoneSectorEnum | null;
  items: CartItem[];
  notes: string;
  isTakeaway: boolean;
  setTable: (tableId: string, tableName: string) => void;
  setSector: (sector: ZoneSectorEnum) => void;
  setTakeaway: (value: boolean) => void;
  addItem: (product: Product, quantity?: number, notes?: string) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  setNotes: (notes: string) => void;
  getSubtotal: () => number;
  getTotal: () => number;
  getItemCount: () => number;
  clearOrder: () => void;
}

export const useWaiterOrderStore = create<WaiterOrderState>((set, get) => ({
  tableId: '',
  tableName: '',
  sector: null,
  items: [],
  notes: '',
  isTakeaway: false,

  setTable: (tableId: string, tableName: string) => {
    set({ tableId, tableName, sector: null });
  },

  setSector: (sector: ZoneSectorEnum) => {
    set({ sector, tableId: '', tableName: '' });
  },

  setTakeaway: (value: boolean) => {
    set({ isTakeaway: value });
  },

  addItem: (product: Product, quantity = 1, notes?: string) => {
    // Pack products (tobos, cajas): en el carrito se cuentan como "packs" (1 tobo,
    // 2 tobos…). La expansión a unidades individuales ocurre al crear la orden.
    const packQty = (product.presentationQuantity ?? 0) > 0
      ? product.presentationQuantity!
      : undefined;

    set((state) => {
      const existingItem = state.items.find((item) => item.product.id === product.id);

      if (existingItem) {
        return {
          items: state.items.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: item.quantity + quantity }
              : item
          ),
        };
      }

      return {
        items: [...state.items, { product, quantity, notes, presentationQty: packQty }],
      };
    });
  },

  removeItem: (productId: string) => {
    set((state) => ({
      items: state.items.filter((item) => item.product.id !== productId),
    }));
  },

  updateQuantity: (productId: string, quantity: number) => {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }

    set((state) => ({
      items: state.items.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item
      ),
    }));
  },

  setNotes: (notes: string) => {
    set({ notes });
  },

  getSubtotal: () => {
    const { items } = get();
    return items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  },

  getTotal: () => {
    return get().getSubtotal();
  },

  getItemCount: () => {
    const { items } = get();
    return items.reduce((sum, item) => sum + item.quantity, 0);
  },

  clearOrder: () => {
    set({ tableId: '', tableName: '', sector: null, items: [], notes: '', isTakeaway: false });
  },
}));
