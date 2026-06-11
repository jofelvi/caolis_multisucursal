'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import Loader from '@/components/shared/Loader/Loader';
import {
  AlertCircle,
  BarChart3,
  Crown,
  Package,
  ShoppingCart,
  TableProperties,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import WeeklySalesChart from '@/app/components/dashboard/WeeklySalesChart';
import SalesTotalsCard from '@/app/components/dashboard/SalesTotalsCard';
import SalesIntervalSelector from '@/app/components/dashboard/SalesIntervalSelector';
import TopProducts from '@/app/components/dashboard/TopProducts';
import TopWaiters from '@/app/components/dashboard/TopWaiters';
import { PRIVATE_ROUTES } from '@/shared';
import { SalesIntervalEnum } from '@/shared';
import {
  useCustomers,
  useOrders,
  useProducts,
  useSuppliers,
} from '@/hooks';
import { Product } from '@/modelTypes/product';
import { Customer } from '@/modelTypes/customer';
import { Order } from '@/modelTypes/order';
import { Supplier } from '@/modelTypes/supplier';
import {
  convertFirebaseDate,
  getRelativeTime,
  getTimeValue,
} from '@/shared/utils/dateHelpers';
import { getIntervalDateRange } from '@/app/components/dashboard/intervalUtils';

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [salesInterval, setSalesInterval] = useState<SalesIntervalEnum>(SalesIntervalEnum.TODAY);
  const { data: products = [], isLoading: productsLoading } = useProducts();
  const { data: customers = [], isLoading: customersLoading } = useCustomers();
  const { data: orders = [], isLoading: ordersLoading } = useOrders();
  const { data: suppliers = [], isLoading: suppliersLoading } = useSuppliers();

  const isLoading = productsLoading || customersLoading || ordersLoading || suppliersLoading;

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/public/login');
    }
  }, [status, router]);

  // Calculate statistics
  const totalProducts = products.length;
  const lowStockProducts = products.filter(
    (p) => p.stock <= (p.minStock || 5),
  ).length;

  // Filtrar órdenes y clientes por intervalo seleccionado
  const { start: intervalStart, end: intervalEnd } = getIntervalDateRange(salesInterval);

  const filteredOrders = orders.filter((o) => {
    if (!o.createdAt) return false;
    const date = convertFirebaseDate(o.createdAt);
    return date >= intervalStart && date <= intervalEnd;
  });

  const filteredCustomers = customers.filter((c) => {
    if (!c.createdAt) return false;
    const date = convertFirebaseDate(c.createdAt);
    return date >= intervalStart && date <= intervalEnd;
  });

  const totalOrders = filteredOrders.length;
  const pendingOrders = filteredOrders.filter(
    (o) => o.status === 'PENDING',
  ).length;
  const totalCustomers = filteredCustomers.length;

  // Generate real recent activities
  const generateRecentActivities = () => {
    const activities: { action: string; time: string; type: string }[] = [];

    // Recent orders (last 3) - filtrar órdenes con fechas válidas
    const recentOrders = orders
      .filter((order) => order.createdAt) // Solo órdenes con fecha
      .sort((a, b) => {
        const dateA = convertFirebaseDate(a.createdAt);
        const dateB = convertFirebaseDate(b.createdAt);
        return dateB.getTime() - dateA.getTime();
      })
      .slice(0, 3);

    recentOrders.forEach((order) => {
      if (order.createdAt) {
        activities.push({
          action: `Nueva orden #${order.id.slice(-4).toUpperCase()}`,
          time: getRelativeTime(order.createdAt),
          type: 'order',
        });
      }
    });

    // Recent customers (last 2) - filtrar clientes con fechas válidas
    const recentCustomers = customers
      .filter((customer) => customer.createdAt) // Solo clientes con fecha
      .sort((a, b) => {
        const dateA = convertFirebaseDate(a.createdAt);
        const dateB = convertFirebaseDate(b.createdAt);
        return dateB.getTime() - dateA.getTime();
      })
      .slice(0, 2);

    recentCustomers.forEach((customer) => {
      if (customer.createdAt) {
        activities.push({
          action: `Cliente registrado: ${customer.name}`,
          time: getRelativeTime(customer.createdAt),
          type: 'user',
        });
      }
    });

    // Recent products (last 1) - filtrar productos con fechas válidas
    const recentProducts = products
      .filter((product) => product.updatedAt || product.createdAt) // Solo productos con fecha
      .sort((a, b) => {
        const dateA = convertFirebaseDate(a.updatedAt || a.createdAt);
        const dateB = convertFirebaseDate(b.updatedAt || b.createdAt);
        return dateB.getTime() - dateA.getTime();
      })
      .slice(0, 1);

    recentProducts.forEach((product) => {
      const productDate = product.updatedAt || product.createdAt;
      if (productDate) {
        activities.push({
          action: `Producto actualizado: ${product.name}`,
          time: getRelativeTime(productDate),
          type: 'product',
        });
      }
    });

    // Sort all activities by time and return top 5
    return activities
      .sort((a, b) => getTimeValue(b.time) - getTimeValue(a.time))
      .slice(0, 5);
  };

  // Las funciones getRelativeTime y getTimeValue ahora se importan desde dateHelpers

  const recentActivities = generateRecentActivities();

  if (status === 'loading' || isLoading)
    return <Loader text="Cargando dashboard..." />;

  return (
    <div className="min-h-screen bg-page p-6">
      {/* Welcome Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-content mb-2">
          ¡Bienvenido, {session?.user?.name}!
        </h1>
        <p className="text-dim text-lg">
          Panel de administración
        </p>
      </div>

      {/* Interval Selector */}
      <div className="mb-4">
        <SalesIntervalSelector selected={salesInterval} onChange={setSalesInterval} />
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Revenue Card */}
        <SalesTotalsCard interval={salesInterval} orders={orders} />

        {/* Orders Card */}
        <Card
          className="hover:scale-105 transition-transform duration-300 cursor-pointer"
          onClick={() => router.push(PRIVATE_ROUTES.ORDERS)}
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium text-dim">
                Órdenes
              </CardTitle>
              <ShoppingCart className="h-5 w-5 text-brand" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-content">
              {totalOrders}
            </div>
            <Badge variant="info" className="mt-2">
              Pendientes: {pendingOrders}
            </Badge>
          </CardContent>
        </Card>

        {/* Customers Card */}
        <Card
          className="hover:scale-105 transition-transform duration-300 cursor-pointer"
          onClick={() => router.push(PRIVATE_ROUTES.CUSTOMERS)}
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium text-dim">
                Clientes
              </CardTitle>
              <Users className="h-5 w-5 text-brand" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-content">
              {totalCustomers}
            </div>
            <Badge variant="default" className="mt-2">
              Registrados
            </Badge>
          </CardContent>
        </Card>

        {/* Products Card */}
        <Card
          className="hover:scale-105 transition-transform duration-300 cursor-pointer"
          onClick={() => router.push(PRIVATE_ROUTES.PRODUCTS)}
        >
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium text-dim">
                Productos
              </CardTitle>
              <Package className="h-5 w-5 text-brand" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-content">
              {totalProducts}
            </div>
            <Badge
              variant={lowStockProducts > 0 ? 'warning' : 'success'}
              className="mt-2"
            >
              {lowStockProducts > 0
                ? `${lowStockProducts} stock bajo`
                : 'Stock OK'}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">
                Ventas de la Semana
              </CardTitle>
              <BarChart3 className="h-5 w-5 text-brand" />
            </div>
          </CardHeader>
          <CardContent>
            <WeeklySalesChart orders={orders} interval={salesInterval} />
          </CardContent>
        </Card>

        {/* Recent Activities */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold">
              Actividad Reciente
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {recentActivities.length > 0 ? (
                recentActivities.map((activity, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 p-3 rounded-lg bg-elevated border border-line"
                  >
                    <div className="w-2 h-2 bg-brand rounded-full mt-2 animate-pulse" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-content">
                        {activity.action}
                      </p>
                      <p className="text-xs text-dim">{activity.time}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-elevated rounded-full flex items-center justify-center mx-auto mb-4">
                    <AlertCircle className="h-8 w-8 text-brand" />
                  </div>
                  <p className="text-content font-medium mb-2">
                    Sin actividad reciente
                  </p>
                  <p className="text-dim text-sm">
                    Las actividades aparecerán aquí cuando comiences a usar el
                    sistema
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top 10 Productos + Menos Vendidos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
        {/* Top 10 Productos */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">
                Top 10 Productos
              </CardTitle>
              <TrendingUp className="h-5 w-5 text-brand" />
            </div>
            <p className="text-xs text-dim">Más vendidos en el período</p>
          </CardHeader>
          <CardContent>
            <TopProducts orders={orders} products={products} mode="top" interval={salesInterval} limit={10} />
          </CardContent>
        </Card>

        {/* Productos Menos Vendidos */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">
                Menos Vendidos
              </CardTitle>
              <TrendingDown className="h-5 w-5 text-danger" />
            </div>
            <p className="text-xs text-dim">Menor rotación en el período</p>
          </CardHeader>
          <CardContent>
            <TopProducts orders={orders} products={products} mode="bottom" interval={salesInterval} limit={10} />
          </CardContent>
        </Card>
      </div>

      {/* Top Mesoneros */}
      <div className="mt-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg font-semibold">
                Top Mesoneros
              </CardTitle>
              <Crown className="h-5 w-5 text-accent" />
            </div>
            <p className="text-xs text-dim">Más eficientes en el período</p>
          </CardHeader>
          <CardContent>
            <TopWaiters orders={orders} interval={salesInterval} />
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold text-content mb-4">
          Acciones Rápidas
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[
            {
              label: 'Nueva Venta',
              icon: ShoppingCart,
              color: 'from-brand to-brand/80',
              route: PRIVATE_ROUTES.POS,
            },
            {
              label: 'Agregar Producto',
              icon: Package,
              color: 'from-brand/90 to-brand',
              route: PRIVATE_ROUTES.PRODUCTS_NEW,
            },
            {
              label: 'Ver Órdenes',
              icon: BarChart3,
              color: 'from-accent to-accent/80',
              route: PRIVATE_ROUTES.ORDERS,
            },
            {
              label: 'Gestionar Mesas',
              icon: TableProperties,
              color: 'from-brand to-brand/80',
              route: PRIVATE_ROUTES.TABLES,
            },
            {
              label: 'Clientes',
              icon: Users,
              color: 'from-ok to-ok/80',
              route: PRIVATE_ROUTES.CUSTOMERS,
            },
            {
              label: 'Proveedores',
              icon: Truck,
              color: 'from-accent to-accent/80',
              route: PRIVATE_ROUTES.SUPPLIERS,
            },
          ].map((action, index) => (
            <Card
              key={index}
              className="cursor-pointer hover:scale-105 transition-all duration-300 group"
              onClick={() => router.push(action.route)}
            >
              <CardContent className="p-6 text-center">
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-r ${action.color} mx-auto mb-3 flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}
                >
                  <action.icon className="h-6 w-6 text-white" />
                </div>
                <p className="text-sm font-medium text-content">
                  {action.label}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
