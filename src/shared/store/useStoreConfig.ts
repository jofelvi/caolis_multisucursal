import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface StoreConfig {
  storeId: string;
  name: string;
  legalName?: string;
  rif?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  logoUrl?: string;
  pagoMovilPhone?: string;
  pagoMovilCedula?: string;
  pagoMovilBank?: string;
  receiptSubtitle?: string;
  receiptFooter?: string;
  taxPercent?: number;
  isActive?: boolean;
}

const DEFAULT_CONFIG: StoreConfig = {
  storeId: 'arena',
  name: 'Caolis POS',
  receiptSubtitle: 'Restaurante & Bar',
  receiptFooter: 'Gracias por su preferencia',
  taxPercent: 16,
};

interface StoreConfigState {
  // Tienda activa seleccionada por el usuario
  activeStore: StoreConfig;
  // Lista de todas las tiendas disponibles
  stores: StoreConfig[];
  loaded: boolean;
  loading: boolean;
  // Cargar todas las tiendas desde la API
  fetchStores: () => Promise<void>;
  // Cambiar tienda activa
  setActiveStore: (store: StoreConfig) => void;
}

export const useStoreConfig = create<StoreConfigState>()(
  persist(
    (set, get) => ({
      activeStore: DEFAULT_CONFIG,
      stores: [],
      loaded: false,
      loading: false,

      fetchStores: async () => {
        if (get().loading) return;
        set({ loading: true });
        try {
          // Import dinámico para evitar circular dependency con apiClient
          const { api } = await import('@/services/api/apiClient');
          const stores = await api.get<StoreConfig[]>('/api/stores');
          if (stores && stores.length > 0) {
            set((state) => ({
              stores,
              // Si la tienda activa ya no existe, usar la primera
              activeStore:
                stores.find((s) => s.storeId === state.activeStore.storeId) ??
                stores[0],
              loaded: true,
            }));
          }
        } catch {
          set({ loaded: true });
        } finally {
          set({ loading: false });
        }
      },

      setActiveStore: (store: StoreConfig) => {
        set({ activeStore: store });
      },
    }),
    {
      name: 'caolis-active-store',
      // Solo persiste la tienda activa, no la lista (se recarga de la API)
      partialize: (state) => ({ activeStore: state.activeStore }),
    },
  ),
);

// Acceso fuera de React (para apiClient)
export const getActiveStoreId = (): string =>
  useStoreConfig.getState().activeStore.storeId ?? 'arena';
