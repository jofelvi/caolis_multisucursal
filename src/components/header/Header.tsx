'use client';

import { useRouter } from 'next/navigation';
import { useUserStore } from '@/shared/store/useUserStore';
import { useSidebarStore } from '@/shared/store/useSidebarStore';
import { useStoreConfig, type StoreConfig } from '@/shared/store/useStoreConfig';
import { Bell, ChevronDown, LogOut, Menu, Settings, User, X, Store, Check } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { PRIVATE_ROUTES, PUBLIC_ROUTES } from '@/shared';
import { cn } from '@/shared/utils/utils';

function StoreSelector() {
  const { activeStore, stores, fetchStores, setActiveStore, loaded } = useStoreConfig();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Cargar tiendas al montar (solo una vez)
  useEffect(() => {
    if (!loaded) fetchStores();
  }, [loaded, fetchStores]);

  // Cerrar al hacer click fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (store: StoreConfig) => {
    setActiveStore(store);
    setOpen(false);
    // Recargar la página para que todos los hooks refresquen sus datos
    window.location.reload();
  };

  // Si solo hay una tienda, no mostrar selector
  if (stores.length <= 1) {
    return (
      <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-elevated border border-line text-sm text-dim">
        <Store size={14} className="text-brand" />
        <span className="font-medium text-content max-w-[120px] truncate">
          {activeStore.name}
        </span>
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-elevated border border-line hover:bg-brand/10 hover:border-brand/30 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-brand/30 shadow-sm text-sm"
      >
        <Store size={14} className="text-brand flex-shrink-0" />
        <span className="font-medium text-content max-w-[140px] truncate hidden sm:block">
          {activeStore.name}
        </span>
        <ChevronDown
          size={13}
          className={cn('text-brand transition-transform duration-200 flex-shrink-0', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-surface backdrop-blur-xl rounded-2xl shadow-xl border border-line z-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-line">
            <p className="text-xs font-semibold text-dim uppercase tracking-wider">Seleccionar tienda</p>
          </div>
          <div className="p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
            {stores.map((store) => (
              <button
                key={store.storeId}
                onClick={() => handleSelect(store)}
                className={cn(
                  'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm transition-all duration-200 text-left',
                  store.storeId === activeStore.storeId
                    ? 'bg-brand/15 text-brand border border-brand/30'
                    : 'text-dim hover:bg-elevated hover:text-content',
                )}
              >
                <div className={cn(
                  'w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-xs font-bold',
                  store.storeId === activeStore.storeId ? 'bg-brand text-white' : 'bg-elevated text-dim',
                )}>
                  {store.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{store.name}</div>
                  {store.address && (
                    <div className="text-[10px] text-dim truncate">{store.address}</div>
                  )}
                </div>
                {store.storeId === activeStore.storeId && (
                  <Check size={14} className="text-brand flex-shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Header() {
  const { user, logout } = useUserStore();
  const { isMobileOpen, toggleCollapsed, toggleMobile } = useSidebarStore();
  const router = useRouter();
  const [showDropdown, setShowDropdown] = useState(false);

  const handleLogout = () => {
    logout();
    router.push(PUBLIC_ROUTES.LOGIN);
  };

  if (!user) return null;

  return (
    <header className="relative z-30 bg-surface/95 backdrop-blur-xl border-b border-line shadow-lg shadow-black/20">
      <div className="flex items-center justify-between px-6 h-[80px]">
        {/* Left side - Hamburger & Title */}
        <div className="flex items-center gap-4">
          <button
            onClick={() =>
              window.innerWidth >= 768 ? toggleCollapsed() : toggleMobile()
            }
            className="p-2 rounded-xl bg-elevated border border-line text-brand hover:text-brand-light hover:bg-brand/10 hover:border-brand/30 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-brand/30 shadow-sm"
          >
            {isMobileOpen && window.innerWidth < 768 ? (
              <X size={20} />
            ) : (
              <Menu size={20} />
            )}
          </button>

          <div className="hidden sm:block w-px h-8 bg-gradient-to-b from-brand to-brand-dark"></div>
          <div>
            <h1 className="text-xl font-bold text-content">Dashboard</h1>
            <p className="text-xs text-dim font-medium">Panel de Administración</p>
          </div>
        </div>

        {/* Right side - Store selector + Actions + User */}
        <div className="flex items-center gap-3">
          {/* Store Selector */}
          <StoreSelector />

          {/* Notifications */}
          <button className="relative p-3 rounded-xl bg-elevated border border-line text-brand hover:text-brand-light hover:bg-brand/10 hover:border-brand/30 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-brand/30 shadow-sm">
            <Bell size={20} />
            <div className="absolute top-1 right-1 w-3 h-3 bg-gradient-to-r from-orange-400 to-red-500 rounded-full animate-pulse shadow-sm"></div>
          </button>

          {/* User Menu */}
          <div className="relative">
            <button
              className="flex items-center gap-3 px-3 py-2 rounded-xl bg-elevated border border-line hover:bg-brand/10 hover:border-brand/30 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-brand/30 shadow-sm"
              onClick={() => setShowDropdown(!showDropdown)}
            >
              <div className="relative">
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-brand to-brand-dark flex items-center justify-center ring-2 ring-brand ring-offset-1 ring-offset-surface">
                  <User className="h-4 w-4 text-white" />
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-gradient-to-r from-green-400 to-emerald-500 rounded-full border-2 border-white shadow-sm"></div>
              </div>
              <div className="text-left hidden sm:block">
                <div className="text-sm font-semibold text-content">{user.name}</div>
                <div className="text-xs text-dim font-medium capitalize">{user.role}</div>
              </div>
              <ChevronDown
                size={16}
                className={cn('text-brand transition-transform duration-200', showDropdown && 'rotate-180')}
              />
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-2 w-56 bg-surface backdrop-blur-xl rounded-2xl shadow-xl border border-line z-50 overflow-hidden">
                <div className="p-2">
                  <div className="px-4 py-3 border-b border-line">
                    <div className="text-sm font-semibold text-content">{user.name}</div>
                    <div className="text-xs text-dim">{user.email || 'admin@caolis.com'}</div>
                  </div>

                  <div className="py-2 space-y-1">
                    <button
                      className="flex items-center gap-3 w-full px-4 py-3 text-sm text-dim hover:bg-elevated hover:text-brand rounded-xl transition-all duration-200"
                      onClick={() => router.push(PRIVATE_ROUTES.SETTINGS)}
                    >
                      <Settings size={16} />
                      <span>Configuración</span>
                    </button>

                    <div className="h-px bg-line my-2"></div>

                    <button
                      className="flex items-center gap-3 w-full px-4 py-3 text-sm text-danger hover:bg-danger/10 hover:text-danger rounded-xl transition-all duration-200"
                      onClick={handleLogout}
                    >
                      <LogOut size={16} />
                      <span>Cerrar Sesión</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
