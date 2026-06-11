'use client';

import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/shared/utils/utils';
import { useSidebarStore } from '@/shared/store/useSidebarStore';
import Image from 'next/image';
import logo from '../../../public/odinsys.webp';
import { useEffect } from 'react';

import {
  FiBarChart,
  FiBox,
  FiCalendar,
  FiClipboard,
  FiCreditCard,
  FiDollarSign,
  FiFileText,
  FiFolder,
  FiGrid,
  FiLayout,
  FiLogIn,
  FiLogOut,
  FiPackage,
  FiSettings,
  FiShoppingCart,
  FiTruck,
  FiUserCheck,
  FiUsers,
} from 'react-icons/fi';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { UserRoleEnum } from '@/shared/types/enumShared';
import { useSession } from 'next-auth/react';
import { SafeNavAnchor } from '@/shared/ui/navigation/SafeNavAnchor';

const menuItems = [
  {
    label: 'Panel',
    path: PRIVATE_ROUTES.DASHBOARD,
    icon: <FiLayout size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER], // Solo admin y manager
  },
  {
    label: 'Categorías',
    path: PRIVATE_ROUTES.CATEGORIES,
    icon: <FiFolder size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Productos',
    path: PRIVATE_ROUTES.PRODUCTS,
    icon: <FiPackage size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Ventas',
    path: PRIVATE_ROUTES.ORDERS,
    icon: <FiShoppingCart size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Cajero puede ver órdenes
  },
  {
    label: 'Facturas',
    path: PRIVATE_ROUTES.INVOICES,
    icon: <FiFileText size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Cajero puede ver facturas (cobro)
  },
  {
    label: 'Proveedores',
    path: PRIVATE_ROUTES.SUPPLIERS,
    icon: <FiTruck size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Mesas',
    path: PRIVATE_ROUTES.TABLES,
    icon: <FiGrid size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.WAITER],
  },
  {
    label: 'Órdenes de Compra',
    path: PRIVATE_ROUTES.PURCHASE_ORDERS,
    icon: <FiClipboard size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Clientes',
    path: PRIVATE_ROUTES.CUSTOMERS,
    icon: <FiUsers size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Empleados',
    path: PRIVATE_ROUTES.EMPLOYEES,
    icon: <FiUserCheck size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Usuarios',
    path: PRIVATE_ROUTES.USERS,
    icon: <FiUsers size={20} />,
    roles: [UserRoleEnum.ADMIN], // Solo admin puede gestionar usuarios
  },
  {
    label: 'Nóminas',
    path: PRIVATE_ROUTES.PAYROLL,
    icon: <FiCalendar size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
  {
    label: 'Reportes',
    path: PRIVATE_ROUTES.REPORTS,
    icon: <FiBarChart size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Cajero puede ver reporte de inventario
  },
  {
    label: 'Cuentas por Cobrar',
    path: PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE,
    icon: <FiDollarSign size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Cajero puede ver cuentas por cobrar
  },
  {
    label: 'Punto de Venta',
    path: PRIVATE_ROUTES.POS,
    icon: <FiCreditCard size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER, UserRoleEnum.WAITER], // POS para cajero y mesero
  },
  {
    label: 'Almacén',
    path: PRIVATE_ROUTES.ALMACEN,
    icon: <FiBox size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Admin, manager y cajero
  },
  {
    label: 'Asistencia',
    path: PRIVATE_ROUTES.ATTENDANCE,
    icon: <FiUserCheck size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER, UserRoleEnum.CASHIER], // Cajero puede verificar asistencia
  },
  {
    label: 'Configuración',
    path: PRIVATE_ROUTES.SETTINGS,
    icon: <FiSettings size={20} />,
    roles: [UserRoleEnum.ADMIN, UserRoleEnum.MANAGER],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { isCollapsed, isMobileOpen, setMobileOpen } = useSidebarStore();

  // Filtrar menús según el rol del usuario
  const userRole = session?.user?.role as UserRoleEnum;
 console.log({userRole});
  const filteredMenuItems = menuItems.filter((item) => {
    // Si no tiene roles definidos, mostrar para todos
    if (!item.roles || item.roles.length === 0) {
      return true;
    }

    // Si no hay sesión o rol, no mostrar nada (excepto items sin roles)
    if (!userRole) {
      return false;
    }

    // Verificar si el rol del usuario está en la lista de roles permitidos
    return item.roles.includes(userRole);
  });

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
          'bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 border-r border-slate-700/50 backdrop-blur-xl transition-all duration-300 flex flex-col shadow-2xl h-screen',
          // Desktop behavior
          'hidden md:flex md:relative',
          isCollapsed ? 'md:w-20' : 'md:w-72',
          // Mobile behavior
          'fixed top-0 left-0 z-50',
          isMobileOpen ? 'flex w-72' : 'hidden md:flex',
        )}
      >
        {/* Header */}
        <div
          className={cn(
            'flex items-center p-6 border-b border-slate-700/50',
            isCollapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 shadow-lg shadow-cyan-500/25">
                <Image
                  src={logo}
                  alt="Logo"
                  width={24}
                  height={24}
                  className="min-w-[24px]"
                />
              </div>
              <div className="absolute -inset-0.5 bg-gradient-to-br from-cyan-400 to-teal-500 rounded-xl blur opacity-30"></div>
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-teal-400 bg-clip-text text-transparent">
                  OdinSys
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  Admin Panel
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Content Container */}
        <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll">
          {!isCollapsed && (
            <div className="px-4 mt-4">
            </div>
          )}

          {/* Navigation */}
          <nav className="flex flex-col gap-2 mt-6 px-4 pb-4">
            {filteredMenuItems.map(({ label, path, icon }) => {
              const isActive = pathname === path;
              return (
                <SafeNavAnchor
                  key={path}
                  href={path}
                  className={cn(
                    'group flex items-center rounded-xl text-sm font-medium transition-all duration-200 relative overflow-hidden',
                    isCollapsed ? 'justify-center p-3 mx-1' : 'gap-3 px-4 py-3',
                    isActive
                      ? 'bg-gradient-to-r from-cyan-500/10 to-teal-500/10 text-brand-light shadow-lg shadow-cyan-500/10 border border-cyan-500/20'
                      : 'text-slate-300 hover:text-brand-light hover:bg-slate-800/50',
                  )}
                  title={isCollapsed ? label : undefined}
                >
                  {isActive && (
                    <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-teal-500/5 rounded-xl"></div>
                  )}
                  <div
                    className={cn(
                      'flex items-center justify-center relative z-10',
                      isCollapsed ? 'w-full' : 'min-w-[24px]',
                      isActive
                        ? 'text-brand-light'
                        : 'text-slate-400 group-hover:text-brand-light',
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
                    <div className="absolute right-0 w-1 h-8 bg-gradient-to-b from-cyan-400 to-teal-500 rounded-l-full"></div>
                  )}
                </SafeNavAnchor>
              );
            })}
          </nav>



          {/* Footer */}
          <div className="p-4 border-t border-slate-700/50">
            {!isCollapsed && (
              <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                <div className="w-2 h-2 bg-gradient-to-r from-cyan-400 to-teal-500 rounded-full animate-pulse"></div>
                <div className="text-xs text-slate-400 font-medium">
                  OdinSys v1.2.0
                </div>
              </div>
            )}
            {isCollapsed && (
              <div className="flex justify-center">
                <div className="w-2 h-2 bg-gradient-to-r from-cyan-400 to-teal-500 rounded-full animate-pulse"></div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
