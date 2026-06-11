'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/shared/utils/utils';
import { useSidebarStore } from '@/shared/store/useSidebarStore';
import Image from 'next/image';
import logo from '../../../public/odinsys.webp';
import { PRIVATE_ROUTES } from '@/shared';
import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useTheme } from 'next-themes';
import { UserRoleEnum } from '@/shared/types/enumShared';
import { hasPermission } from '@/shared/constantsRoutes/sidebarPermissions';
import { Moon, Sun } from 'lucide-react';
import { SafeNavAnchor } from '@/shared/ui/navigation/SafeNavAnchor';

import {
  FiBarChart,
  FiCalendar,
  FiClipboard,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiFolder,
  FiGrid,
  FiLayout,
  FiPackage,
  FiShoppingCart,
  FiTruck,
  FiUserCheck,
  FiUsers,
  FiBox,
  FiPercent,
  FiCheckSquare,
  FiMapPin,
  FiSend,
} from 'react-icons/fi';

const menuItems = [
  {
    label: 'Panel',
    path: PRIVATE_ROUTES.DASHBOARD,
    icon: <FiLayout size={20} />,
  },
  {
    label: 'Categorías',
    path: PRIVATE_ROUTES.CATEGORIES,
    icon: <FiFolder size={20} />,
  },
  {
    label: 'Productos',
    path: PRIVATE_ROUTES.PRODUCTS,
    icon: <FiPackage size={20} />,
  },
  {
    label: 'Órdenes',
    path: PRIVATE_ROUTES.ORDERS,
    icon: <FiShoppingCart size={20} />,
  },
  {
    label: 'Facturas',
    path: PRIVATE_ROUTES.INVOICES,
    icon: <FiFileText size={20} />,
  },
  {
    label: 'Proveedores',
    path: PRIVATE_ROUTES.SUPPLIERS,
    icon: <FiTruck size={20} />,
  },
  { label: 'Mesas', path: PRIVATE_ROUTES.TABLES, icon: <FiGrid size={20} /> },
  {
    label: 'Órdenes de Compra',
    path: PRIVATE_ROUTES.PURCHASE_ORDERS,
    icon: <FiClipboard size={20} />,
  },
  {
    label: 'Clientes',
    path: PRIVATE_ROUTES.CUSTOMERS,
    icon: <FiUsers size={20} />,
  },
  {
    label: 'Empleados',
    path: PRIVATE_ROUTES.EMPLOYEES,
    icon: <FiUserCheck size={20} />,
  },
  {
    label: 'Usuarios',
    path: PRIVATE_ROUTES.USERS,
    icon: <FiUsers size={20} />,
  },
  {
    label: 'Nóminas',
    path: '/private/payroll',
    icon: <FiCalendar size={20} />,
  },
  {
    label: 'Reportes',
    path: '/private/reports',
    icon: <FiBarChart size={20} />,
  },
  {
    label: 'Cuentas por Cobrar',
    path: PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE,
    icon: <FiDollarSign size={20} />,
  },
  {
    label: 'WhatsApp Logs',
    path: PRIVATE_ROUTES.WHATSAPP_LOGS,
    icon: <FiFileText size={20} />,
  },
  {
    label: 'Verificar Pagos',
    path: PRIVATE_ROUTES.VERIFY_PAYMENTS,
    icon: <FiCheckSquare size={20} />,
  },
  {
    label: 'Punto de Venta',
    path: PRIVATE_ROUTES.POS,
    icon: <FiCreditCard size={20} />,
  },
  {
    label: 'Caja Diario',
    path: PRIVATE_ROUTES.ALMACEN_DIARIO,
    icon: <FiBox size={20} />,
  },
  {
    label: 'Tiendas',
    path: PRIVATE_ROUTES.STORES,
    icon: <FiMapPin size={20} />,
  },
  {
    label: 'Notas de Entrega',
    path: PRIVATE_ROUTES.DELIVERY_NOTES,
    icon: <FiSend size={20} />,
  },
  {
    label: 'Presupuestos',
    path: PRIVATE_ROUTES.BUDGETS,
    icon: <FiFileText size={20} />,
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { isCollapsed, isMobileOpen, setMobileOpen } = useSidebarStore();
  const { theme, setTheme } = useTheme();

  // Obtener el rol del usuario
  const userRole = session?.user?.role as UserRoleEnum | undefined;

  // Filtrar elementos del menú según permisos del rol
  const filteredMenuItems = menuItems.filter((item) =>
    hasPermission(item.path, userRole),
  );

  // Close mobile sidebar when clicking outside or changing route
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [setMobileOpen]);

  useEffect(() => {
    if (isMobileOpen) {
      setMobileOpen(false);
    }
  }, [pathname]);

  return (
    <>
      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'h-screen bg-sidebar border-r border-line transition-all duration-300 flex flex-col shadow-2xl',
          // Desktop behavior
          'hidden md:flex',
          isCollapsed ? 'md:w-20' : 'md:w-72',
          // Mobile behavior
          'md:relative fixed top-0 left-0 z-50',
          isMobileOpen ? 'flex w-72' : 'hidden md:flex',
        )}
      >
        {/* Header */}
        <div
          className={cn(
            'flex items-center px-6 h-[80px] border-b border-line flex-shrink-0',
            isCollapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white shadow-sm border border-line">
                <Image
                  src={logo}
                  alt="Logo"
                  width={28}
                  height={28}
                  unoptimized
                  className="min-w-[28px] object-contain"
                />
              </div>
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="text-xl font-bold bg-gradient-to-r from-brand-dark to-brand bg-clip-text text-transparent">
                  OdinSys
                </span>
                <span className="text-xs text-dim font-medium">
                  Admin Panel
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex flex-col gap-2 mt-6 px-4 pb-4 flex-grow overflow-y-auto sidebar-scroll">
          {filteredMenuItems.map(({ label, path, icon }) => {
            const isActive = pathname === path;
            return (
              <SafeNavAnchor
                key={path}
                href={path}
                debugLabel={`sidebar:${label}`}
                className={cn(
                  'group flex items-center rounded-xl text-sm font-medium transition-all duration-200 relative overflow-hidden cursor-pointer',
                  isCollapsed ? 'justify-center p-3 mx-1' : 'gap-3 px-4 py-3',
                  isActive
                    ? 'bg-brand/10 text-brand shadow-lg shadow-brand/10 border border-brand/20'
                    : 'text-dim hover:text-brand hover:bg-elevated',
                )}
                title={isCollapsed ? label : undefined}
              >
                {isActive && (
                  <div className="absolute inset-0 bg-gradient-to-r from-brand/5 to-transparent rounded-xl"></div>
                )}
                <div
                  className={cn(
                    'flex items-center justify-center relative z-10',
                    isCollapsed ? 'w-full' : 'min-w-[24px]',
                    isActive ? 'text-brand' : 'text-dim group-hover:text-brand',
                  )}
                >
                  {icon}
                </div>
                {!isCollapsed && (
                  <span className="relative z-10 transition-colors duration-200">
                    {label}
                  </span>
                )}
                {isActive && (
                  <div className="absolute right-0 w-1 h-8 bg-gradient-to-b from-brand to-brand-dark rounded-l-full"></div>
                )}
              </SafeNavAnchor>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-line flex-shrink-0 space-y-2">
          {/* Theme Toggle */}
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className={cn(
              'w-full flex items-center rounded-lg border border-line bg-elevated transition-all duration-200',
              'hover:border-brand/40 hover:bg-brand/10',
              isCollapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5',
            )}
            title={
              theme === 'dark'
                ? 'Cambiar a modo claro'
                : 'Cambiar a modo oscuro'
            }
          >
            {theme === 'dark' ? (
              <Sun size={16} className="text-amber-400 flex-shrink-0" />
            ) : (
              <Moon size={16} className="text-brand flex-shrink-0" />
            )}
            {!isCollapsed && (
              <span className="text-xs font-medium text-dim">
                {theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro'}
              </span>
            )}
          </button>

          {!isCollapsed && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-elevated border border-line">
              <div className="w-2 h-2 bg-brand rounded-full animate-pulse"></div>
              <div className="text-xs text-dim font-medium">OdinSys v1.2.0</div>
            </div>
          )}
          {isCollapsed && (
            <div className="flex justify-center">
              <div className="w-2 h-2 bg-brand rounded-full animate-pulse"></div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
