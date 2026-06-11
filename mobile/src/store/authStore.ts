import { create } from 'zustand';
import { api, setAccessToken, getAccessToken, setUnauthorizedHandler } from '../services/api/apiClient';
import { disconnectSocket } from '../services/api/socketClient';
import { UserRoleEnum } from '../types';

export interface AuthUser {
  id: string;
  uid: string; // alias de id para retrocompat con codigo que venia de Firebase (user.uid)
  name: string;
  displayName?: string | null; // alias de name
  email: string | null;
  phone?: string | null;
  address?: string | null;
  memberNumber?: string | null;
  role: UserRoleEnum;
  isActive: boolean;
}

interface LoginResponse {
  accessToken: string;
  user: Omit<AuthUser, 'uid' | 'displayName'>;
}

function hydrateUser(raw: LoginResponse['user']): AuthUser {
  return {
    ...raw,
    uid: raw.id,
    displayName: raw.name,
    role: normalizeRole(raw.role),
  };
}

interface AuthState {
  user: AuthUser | null;
  customer: AuthUser | null; // alias de user para retrocompat (codigo que venia del "customer" separado)
  role: UserRoleEnum;
  isInitializing: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    name: string,
    phone?: string,
    memberNumber?: string | null,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (data: {
    name?: string;
    phone?: string | null;
    address?: string | null;
    memberNumber?: string | null;
  }) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  clearError: () => void;
  initialize: () => Promise<void>;
}

function normalizeRole(role: unknown): UserRoleEnum {
  const raw = String(role ?? '').toLowerCase();
  const valid = Object.values(UserRoleEnum) as string[];
  return valid.includes(raw) ? (raw as UserRoleEnum) : UserRoleEnum.CUSTOMER;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  customer: null,
  role: UserRoleEnum.CUSTOMER,
  isInitializing: true,
  isLoading: false,
  isAuthenticated: false,
  error: null,

  signIn: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<LoginResponse>('/api/auth/login', { email, password });
      await setAccessToken(res.accessToken);
      const user = hydrateUser(res.user);
      set({
        user,
        customer: user,
        role: user.role,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error al iniciar sesion';
      set({ error: errorMessage, isLoading: false });
      throw error;
    }
  },

  signUp: async (email, password, name, phone, memberNumber) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<LoginResponse>('/api/auth/register', {
        email,
        password,
        name,
        phone: phone ?? null,
        memberNumber: memberNumber ?? null,
        role: UserRoleEnum.CUSTOMER,
      });
      await setAccessToken(res.accessToken);
      const user = hydrateUser(res.user);
      set({
        user,
        customer: user,
        role: user.role,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error al registrarse';
      set({ error: errorMessage, isLoading: false });
      throw error;
    }
  },

  signOut: async () => {
    set({ isLoading: true });
    try {
      await setAccessToken(null);
      await disconnectSocket();
      set({
        user: null,
        customer: null,
        role: UserRoleEnum.CUSTOMER,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error al cerrar sesion';
      set({ error: errorMessage, isLoading: false });
    }
  },

  updateProfile: async (data) => {
    const { user } = get();
    if (!user) return;

    set({ isLoading: true, error: null });
    try {
      // Si el usuario es customer, actualizar en /api/customers; si es staff, en /api/users
      const path =
        user.role === UserRoleEnum.CUSTOMER
          ? `/api/customers/${user.id}`
          : `/api/users/${user.id}`;
      const updated = await api.patch<Partial<AuthUser>>(path, data);
      const merged: AuthUser = {
        ...user,
        ...updated,
        uid: user.id,
        displayName: (updated.name ?? user.name) ?? null,
        role: user.role,
      };
      set({ user: merged, customer: merged, isLoading: false });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error al actualizar perfil';
      set({ error: errorMessage, isLoading: false });
      throw error;
    }
  },

  forgotPassword: async (email: string) => {
    const trimmed = email.trim();
    if (!trimmed) throw new Error('El email es requerido');
    // Endpoint opcional — si no existe en backend, api.post lanza 404
    await api.post('/api/auth/forgot-password', { email: trimmed });
  },

  clearError: () => set({ error: null }),

  initialize: async () => {
    // Handler global para 401 → forzar logout
    setUnauthorizedHandler(async () => {
      await setAccessToken(null);
      await disconnectSocket();
      set({
        user: null,
        customer: null,
        role: UserRoleEnum.CUSTOMER,
        isAuthenticated: false,
      });
    });

    try {
      const token = await getAccessToken();
      if (!token) {
        set({ isInitializing: false });
        return;
      }
      // Validar sesion contra /api/auth/me
      const raw = await api.get<LoginResponse['user']>('/api/auth/me');
      const user = hydrateUser(raw);
      set({
        user,
        customer: user,
        role: user.role,
        isAuthenticated: true,
        isInitializing: false,
      });
    } catch {
      // Token invalido o expirado → limpiar
      await setAccessToken(null);
      set({
        user: null,
        customer: null,
        role: UserRoleEnum.CUSTOMER,
        isAuthenticated: false,
        isInitializing: false,
      });
    }
  },
}));
