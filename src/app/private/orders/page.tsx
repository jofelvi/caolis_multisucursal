'use client';
import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FiClock,
  FiDollarSign,
  FiDownload,
  FiEye,
  FiFilter,
  FiMapPin,
  FiRefreshCw,
  FiSearch,
  FiShield,
  FiShoppingCart,
  FiUser,
  FiX,
  FiCheck,
} from 'react-icons/fi';
import { useQueryClient } from '@tanstack/react-query';
import { useAccountsReceivable } from '@/hooks/useAccountsReceivable';
import { useUsers } from '@/hooks/useUsers';
import { useCustomers } from '@/hooks/useCustomers';
import { useOrders, useUpdateOrder } from '@/hooks/useOrders';
import { useTables, type Table } from '@/hooks/useTables';
import { User } from '@/modelTypes/user';
import { Payment } from '@/modelTypes/payment';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import {
  convertFirebaseDate,
  formatDate,
  getDateRange,
  getStartOfDay,
  getEndOfDay,
} from '@/shared/utils/dateHelpers';
import { Order } from '@/modelTypes/order';
import {
  OrderStatusEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  UserRoleEnum,
  DateFilterEnum,
} from '@/shared';
import { Button } from '@/components/shared/button/Button';
import { useUserStore } from '@/shared/store/useUserStore';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import { formatCurrency } from '@/shared/utils/currencyHelpers';
import { getDisplayOrderNumber } from '@/shared/utils/orderNumber';
import { Badge } from '@/shared/ui/badge/badge';
import Modal from '@/shared/ui/modal';
import { ColumnDef } from '@tanstack/react-table';
import Table from '@/components/shared/Table';
import { api } from '@/services/api/apiClient';
import SelectCustom from '@/components/shared/selectCustom/SelectCustom';
import { useToast } from '@/components/hooks/useToast';
import { orderKeys } from '@/hooks/useOrders';

// Filtrar órdenes por rango de fechas en memoria
function filterByDateRange(orders: Order[], startDate: Date, endDate: Date): Order[] {
  return orders.filter((o) => {
    if (!o.createdAt) return false;
    const date = convertFirebaseDate(o.createdAt);
    return date >= startDate && date <= endDate;
  });
}

export default function OrdersPage() {
  const { user } = useUserStore();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: tables = [] } = useTables();
  const { data: allOrders = [], isLoading: loading, refetch: refetchOrders } = useOrders();
  const { data: customersData = [] } = useCustomers();
  const updateOrder = useUpdateOrder();

  const [statusFilter, setStatusFilter] = useState<OrderStatusEnum | 'ALL'>('ALL');
  const [dateFilter, setDateFilter] = useState<DateFilterEnum>(DateFilterEnum.TODAY);
  const [customDate, setCustomDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const PAGE_SIZE = 20;
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [selectedOrderPayments, setSelectedOrderPayments] = useState<Payment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [savingWaiterOrderId, setSavingWaiterOrderId] = useState<string | null>(null);
  const [hoveredOrder, setHoveredOrder] = useState<Order | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  // Filtrar órdenes por fecha en memoria
  const orders = useMemo(() => {
    let startDate: Date;
    let endDate: Date;
    if (dateFilter === DateFilterEnum.CUSTOM) {
      const selectedDate = new Date(customDate + 'T00:00:00');
      startDate = getStartOfDay(selectedDate);
      endDate = getEndOfDay(selectedDate);
    } else {
      const range = getDateRange(dateFilter);
      startDate = range.startDate;
      endDate = range.endDate;
    }

    let filtered = filterByDateRange(allOrders, startDate, endDate);

    // Filtrar por rol
    if (user?.role === UserRoleEnum.CUSTOMER) {
      filtered = filtered.filter((o) => o.customerId === user.id);
    }

    return filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [allOrders, dateFilter, customDate, user]);

  const fetchOrders = () => { refetchOrders(); setCurrentPage(0); };

  // React Query hooks for accounts receivable and users
  const { data: receivablesData = [] } = useAccountsReceivable();
  const { data: usersData = [] } = useUsers();

  const accountReceivables = receivablesData;
  const waiters = useMemo(() =>
    usersData.filter((u) => u.role === UserRoleEnum.WAITER && u.isActive),
    [usersData]
  );

  // Cargar pagos de la orden seleccionada
  React.useEffect(() => {
    if (selectedOrder && selectedOrder.id && loadingPayments) {
      api.get<Payment[]>('/api/payments', { orderId: selectedOrder.id })
        .then((payments) => setSelectedOrderPayments(payments))
        .catch(() => setSelectedOrderPayments([]))
        .finally(() => setLoadingPayments(false));
    }
  }, [selectedOrder?.id, loadingPayments]);

  const getTableName = (tableId: string): string => {
    const table = tables.find((t) => (t as any).id === tableId);
    return table ? `Mesa ${(table as any).number}` : tableId;
  };

  const handleRowMouseEnter = (e: React.MouseEvent<HTMLTableRowElement>, order: Order) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const tooltipWidth = 288;
    const tooltipHeight = Math.min(380, 140 + order.items.length * 36);
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 12;

    // Calcular el borde izquierdo del contenido (después del sidebar)
    const sidebar = document.querySelector('aside, nav, [data-sidebar]');
    const sidebarRight = sidebar ? sidebar.getBoundingClientRect().right : 0;
    const safeLeft = Math.max(margin, sidebarRight + margin);

    // Intentar a la derecha de la fila
    let left = rect.right + 10;

    // Si no cabe a la derecha, ponerlo a la izquierda de la fila
    if (left + tooltipWidth > viewportWidth - margin) {
      left = rect.left - tooltipWidth - 10;
    }

    // Si tapa el sidebar, empujar a la derecha
    if (left < safeLeft) {
      left = safeLeft;
    }

    // Centrar verticalmente respecto a la fila
    let top = rect.top + rect.height / 2 - tooltipHeight / 2;

    // Clamp: no salirse por abajo ni por arriba
    if (top + tooltipHeight > viewportHeight - margin) {
      top = viewportHeight - tooltipHeight - margin;
    }
    if (top < margin) top = margin;

    setTooltipPos({ top, left });
    setHoveredOrder(order);
  };

  const handleRowMouseLeave = () => {
    setHoveredOrder(null);
  };


  const getWaiterName = (waiterId: string): string => {
    const waiter = waiters.find((w) => w.id === waiterId);
    return waiter?.name ?? waiterId.slice(0, 6);
  };

  const handleAssignWaiter = async (orderId: string, waiterId: string | null) => {
    setSavingWaiterOrderId(orderId);

    // Optimistic update
    const queryKey = orderKeys.list(undefined);
    const previous = qc.getQueryData<Order[]>(queryKey);
    qc.setQueryData<Order[]>(queryKey, (old) =>
      old?.map((o) => (o.id === orderId ? { ...o, waiterId: waiterId ?? undefined } : o)),
    );

    try {
      await api.patch(`/api/orders/${orderId}`, { waiterId: waiterId ?? null });
      const waiterName = waiterId ? waiters.find((w) => w.id === waiterId)?.name : null;
      toast.success({
        title: 'Mesonero actualizado',
        description: waiterName ? `Asignado a ${waiterName}` : 'Mesonero removido',
      });
    } catch {
      qc.setQueryData(queryKey, previous);
      toast.error({ title: 'Error', description: 'No se pudo asignar el mesonero' });
    } finally {
      setSavingWaiterOrderId(null);
    }
  };

  const customerById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customersData) {
      map.set(c.id, c.name);
    }
    return map;
  }, [customersData]);

  // orders ya viene filtrado por fecha desde useMemo
  // Filtrar por estado
  const statusFilteredOrders = orders.filter(
    (order) => statusFilter === 'ALL' || order.status === statusFilter,
  );

  const matchesSearch = (order: Order): boolean => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    const tableName = order.tableId ? getTableName(order.tableId).toLowerCase() : '';
    const orderNumber = (order.orderNumber ?? '').toLowerCase();
    const customerName = order.customerId ? (customerById.get(order.customerId) ?? '').toLowerCase() : '';
    return (
      order.id.toLowerCase().includes(q) ||
      orderNumber.includes(q) ||
      tableName.includes(q) ||
      (order.customerAlias?.toLowerCase().includes(q) ?? false) ||
      customerName.includes(q) ||
      (order.notes?.toLowerCase().includes(q) ?? false) ||
      order.items.some((item) => item.name.toLowerCase().includes(q))
    );
  };

  // Con búsqueda activa: ignorar filtro de estado, buscar en todas las órdenes del período
  const filteredOrders = searchTerm.trim()
    ? orders.filter(matchesSearch)
    : statusFilteredOrders;

  // Mapa de cuentas por cobrar indexado por orderId para lookup O(1)
  const receivableByOrderId = React.useMemo(() => {
    const map = new Map<string, AccountReceivable>();
    for (const ar of accountReceivables) {
      if (ar.orderId) map.set(ar.orderId, ar);
    }
    return map;
  }, [accountReceivables]);

  // Calcular totales separando cobrado vs créditos
  const { totalCobrado, totalCreditos, totalVentas } = React.useMemo(() => {
    let cobrado = 0;
    let creditos = 0;
    let ventas = 0;
    for (const order of orders) {
      const ar = receivableByOrderId.get(order.id);
      const isPaid = order.paymentStatus === PaymentStatusEnum.PAID || order.paymentStatus === PaymentStatusEnum.PARTIAL;

      if (ar) {
        // Orden con cuenta por cobrar (credito)
        const pendiente = Math.max(ar.amount - ar.paidAmount, 0);
        creditos += pendiente;
        // Lo cobrado es lo que ya se pago de la cuenta
        cobrado += ar.paidAmount;
        ventas += order.total;
      } else if (isPaid) {
        // Orden pagada normalmente (sin credito)
        cobrado += order.total;
        ventas += order.total;
      }
    }
    return {
      totalCobrado: Math.max(cobrado, 0),
      totalCreditos: Math.max(creditos, 0),
      totalVentas: Math.max(ventas, 0),
    };
  }, [orders, receivableByOrderId]);

  const handleOrderClick = (order: Order) => {
    // Si la orden está pagada, mostrar modal con resumen y cargar pagos
    if (order.status === OrderStatusEnum.PAID) {
      setSelectedOrder(order);
      setSelectedOrderPayments([]);
      setShowOrderModal(true);
      setLoadingPayments(true);
      return;
    }

    // Si tiene mesa asociada, ir a POS con tableId
    if (order.tableId) {
      router.push(
        `${PRIVATE_ROUTES.POS_ORDER}?tableId=${order.tableId}&orderId=${order.id}`,
      );
    } else {
      // Pedido para llevar/delivery - ir a POS con datos de la orden
      router.push(`${PRIVATE_ROUTES.POS_ORDER}?orderId=${order.id}`);
    }
  };

  const handleCloseModal = () => {
    setShowOrderModal(false);
    setSelectedOrder(null);
    setSelectedOrderPayments([]);
  };

  const getStatusColor = (status: OrderStatusEnum) => {
    switch (status) {
      case OrderStatusEnum.PENDING:
        return 'bg-accent/15 text-accent border-accent/30';
      case OrderStatusEnum.IN_PROGRESS:
        return 'bg-brand/15 text-brand border-brand/30';
      case OrderStatusEnum.READY:
        return 'bg-ok/15 text-ok border-ok/30';
      case OrderStatusEnum.DELIVERED:
        return 'bg-accent/15 text-accent border-accent/30';
      case OrderStatusEnum.PAID:
        return 'bg-ok/15 text-ok border-ok/30';
      case OrderStatusEnum.CREDIT:
        return 'bg-elevated text-content border-line';
      case OrderStatusEnum.CANCELLED:
        return 'bg-danger/15 text-danger border-danger/30';
      default:
        return 'bg-elevated text-content border-line';
    }
  };

  const getPaymentStatusColor = (status: PaymentStatusEnum) => {
    switch (status) {
      case PaymentStatusEnum.PAID:
        return 'bg-ok/15 text-ok';
      case PaymentStatusEnum.PENDING:
        return 'bg-accent/15 text-accent';
      case PaymentStatusEnum.PARTIAL:
        return 'bg-accent/15 text-accent';
      case PaymentStatusEnum.CANCELLED:
        return 'bg-danger/15 text-danger';
      case PaymentStatusEnum.PENDING_VERIFICATION:
        return 'bg-accent/15 text-accent';
      default:
        return 'bg-elevated text-content';
    }
  };

  const getStatusLabel = (status: OrderStatusEnum) => {
    const labels = {
      [OrderStatusEnum.PENDING]: 'Pendiente',
      [OrderStatusEnum.IN_PROGRESS]: 'En Progreso',
      [OrderStatusEnum.READY]: 'Lista',
      [OrderStatusEnum.DELIVERED]: 'Entregada',
      [OrderStatusEnum.PAID]: 'Pagada',
      [OrderStatusEnum.CREDIT]: 'Crédito',
      [OrderStatusEnum.CANCELLED]: 'Cancelada',
    };
    return labels[status] || status;
  };

  const paymentMethodLabels: Record<PaymentMethodEnum, string> = {
    [PaymentMethodEnum.CASH_BS]: 'Efectivo Bs',
    [PaymentMethodEnum.CASH_USD]: 'Efectivo USD',
    [PaymentMethodEnum.CARD]: 'Tarjeta',
    [PaymentMethodEnum.TRANSFER]: 'Transferencia',
    [PaymentMethodEnum.PAGO_MOVIL]: 'Pago Movil',
    [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: 'Pago Movil Manual',
    [PaymentMethodEnum.MIXED]: 'Pago Mixto',
    [PaymentMethodEnum.PENDING]: 'Pendiente',
  };

  const getPaymentMethodLabel = (method?: PaymentMethodEnum | null): string => {
    if (!method) return '—';
    return paymentMethodLabels[method] ?? method;
  };

  const getPaymentStatusLabel = (status: PaymentStatusEnum) => {
    const labels: Record<PaymentStatusEnum, string> = {
      [PaymentStatusEnum.PAID]: 'Pagado',
      [PaymentStatusEnum.PENDING]: 'Pendiente',
      [PaymentStatusEnum.PARTIAL]: 'Parcial',
      [PaymentStatusEnum.CANCELLED]: 'Cancelado',
      [PaymentStatusEnum.REFUNDED]: 'Reembolsado',
      [PaymentStatusEnum.PENDING_VERIFICATION]: 'Por Verificar',
    };
    return labels[status] || status;
  };

  // Paginacion
  const totalPages = Math.ceil(filteredOrders.length / PAGE_SIZE);
  const paginatedOrders = filteredOrders.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  // Columnas para el shared Table (vista desktop)
  const orderColumns: ColumnDef<Order>[] = [
    {
      accessorKey: 'id',
      header: 'Orden',
      cell: ({ row }) => {
        const o = row.original;
        const location = o.tableId ? getTableName(o.tableId) : (o.orderType === 'takeaway' ? 'Para Llevar' : 'Delivery');
        return (
          <div>
            <div className="font-mono font-semibold text-content text-sm">
              {getDisplayOrderNumber(o)}
            </div>
            <div className="text-xs text-dim flex items-center gap-1">
              {o.tableId && <FiMapPin className="w-3 h-3" />}
              {location} · {o.items.length} {o.items.length === 1 ? 'item' : 'items'}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Estado',
      cell: ({ row }) => {
        const o = row.original;
        const payStatus = o.paymentStatus || PaymentStatusEnum.PENDING;
        return (
          <div className="flex flex-col gap-1">
            <Badge className={getStatusColor(o.status)}>{getStatusLabel(o.status)}</Badge>
            {o.status !== OrderStatusEnum.CANCELLED && payStatus !== PaymentStatusEnum.PAID && (
              <Badge className={getPaymentStatusColor(payStatus)}>{getPaymentStatusLabel(payStatus)}</Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'paymentMethod',
      header: 'Metodo',
      cell: ({ row }) => <span className="text-xs">{getPaymentMethodLabel(row.original.paymentMethod)}</span>,
    },
    {
      accessorKey: 'total',
      header: 'Monto',
      cell: ({ row }) => {
        const ar = receivableByOrderId.get(row.original.id);
        const pendiente = ar ? ar.amount - ar.paidAmount : 0;
        const cobrado = ar ? row.original.total - pendiente : row.original.total;
        return (
          <div>
            <span className="font-medium text-ok">{formatCurrency(Math.max(cobrado, 0))}</span>
            {pendiente > 0.01 && (
              <div className="text-[11px] text-accent">Credito: {formatCurrency(pendiente)}</div>
            )}
          </div>
        );
      },
    },
    {
      id: 'waiter',
      header: 'Mesonero',
      cell: ({ row }) => (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={row.original.waiterId ?? ''}
            onChange={(e) => { void handleAssignWaiter(row.original.id, e.target.value || null); }}
            disabled={savingWaiterOrderId === row.original.id}
            className="text-xs border border-line rounded px-1.5 py-1 bg-surface text-dim focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50 w-full max-w-[140px]"
          >
            <option value="">— Sin asignar —</option>
            {waiters.map((w) => (<option key={w.id} value={w.id}>{w.name}</option>))}
          </select>
        </div>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Fecha',
      cell: ({ row }) => (
        <div>
          <div className="text-content">{formatDate(row.original.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
          <div className="text-xs text-dim">{new Date(row.original.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleOrderClick(row.original)}
            className="flex items-center gap-1"
          >
            <FiEye className="w-3 h-3" /> Ver
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/private/orders/${row.original.id}/details`);
            }}
            className="flex items-center gap-1 border-line text-dim hover:bg-elevated"
            title="Ver auditoría de impresión"
          >
            <FiShield className="w-3 h-3" /> Audit
          </Button>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-elevated flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand mx-auto"></div>
          <p className="mt-4 text-dim">Cargando órdenes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4">
        {/* Header compacto */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center shrink-0">
              <FiShoppingCart className="text-brand w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold text-content">Ordenes</h1>
              <p className="text-dim text-xs">
                {filteredOrders.length} ordenes · {orders.filter((o) => o.status === OrderStatusEnum.PENDING).length} pendientes
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchOrders()}
                disabled={loading}
                className="h-8"
              >
                <FiRefreshCw className={`w-3.5 h-3.5 sm:mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Actualizar</span>
              </Button>
              <Button variant="outline" size="sm" className="h-8">
                <FiDownload className="w-3.5 h-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Exportar</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Filtros en una sola barra */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3 mb-3">
          <div className="space-y-2.5">
            {/* Búsqueda + Período */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-dim w-3.5 h-3.5" />
                <input
                  type="text"
                  placeholder="Buscar orden, mesa, cliente, producto..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 text-sm border border-line rounded-lg bg-page text-content placeholder:text-dim focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-dim hover:text-content">
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <SelectCustom
                  id="dateFilter"
                  value={dateFilter}
                  onChange={(val) => setDateFilter(val as DateFilterEnum)}
                  options={[
                    { value: DateFilterEnum.TODAY, label: 'Hoy' },
                    { value: DateFilterEnum.YESTERDAY, label: 'Ayer' },
                    { value: DateFilterEnum.LAST_WEEK, label: 'Ultima semana' },
                    { value: DateFilterEnum.LAST_TWO_WEEKS, label: '2 semanas' },
                    { value: DateFilterEnum.THIS_MONTH, label: 'Este mes' },
                    { value: DateFilterEnum.LAST_MONTH, label: 'Mes anterior' },
                    { value: DateFilterEnum.CUSTOM, label: 'Fecha especifica' },
                  ]}
                  selectClassName="h-[34px] min-w-[140px]"
                />
                {dateFilter === DateFilterEnum.CUSTOM && (
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="h-[34px] px-3 text-sm border border-line rounded-xl bg-surface/90 text-content focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                  />
                )}
              </div>
            </div>

            {/* Estado pills - scroll horizontal en mobile */}
            <div className="flex gap-1 items-center overflow-x-auto pb-0.5 -mx-1 px-1 scrollbar-none">
              {(['ALL', ...Object.values(OrderStatusEnum)] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === status
                      ? 'bg-brand text-white shadow-sm'
                      : 'bg-page text-dim hover:bg-elevated border border-line'
                  }`}
                >
                  {status === 'ALL' ? 'Todas' : getStatusLabel(status as OrderStatusEnum)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3 mb-3">
          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <p className="text-xs text-dim">Ordenes</p>
            <p className="text-xl font-bold text-content">{filteredOrders.length}</p>
            <div className="flex gap-2 mt-1 text-[10px]">
              <span className="text-accent">{orders.filter((o) => o.status === OrderStatusEnum.PENDING).length} pend.</span>
              <span className="text-brand">{orders.filter((o) => o.status === OrderStatusEnum.IN_PROGRESS).length} prog.</span>
            </div>
          </div>

          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-line/50">
            <p className="text-xs text-dim">Total Ventas</p>
            <p className="text-xl font-bold text-content">{formatCurrency(totalVentas)}</p>
            <p className="text-[10px] text-dim mt-1">Ordenes pagadas</p>
          </div>

          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-ok/30">
            <p className="text-xs text-ok font-medium">Cobrado</p>
            <p className="text-xl font-bold text-ok">{formatCurrency(totalCobrado)}</p>
            <p className="text-[10px] text-ok/70 mt-1">Dinero recibido</p>
          </div>

          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-accent/30">
            <p className="text-xs text-accent font-medium">Creditos</p>
            <p className="text-xl font-bold text-accent">{formatCurrency(totalCreditos)}</p>
            <p className="text-[10px] text-accent/70 mt-1">Pendiente por cobrar</p>
          </div>

          <div className="bg-surface/90 backdrop-blur-sm rounded-xl p-3.5 shadow-sm border border-danger/30">
            <p className="text-xs text-danger font-medium">Canceladas</p>
            <p className="text-xl font-bold text-danger">
              {orders.filter((o) => o.status === OrderStatusEnum.CANCELLED).length}
            </p>
            <p className="text-[10px] text-danger/70 mt-1">
              {formatCurrency(orders.filter((o) => o.status === OrderStatusEnum.CANCELLED).reduce((s, o) => s + o.total, 0))}
            </p>
          </div>
        </div>

        {/* Orders List */}
        {filteredOrders.length === 0 ? (
          <div className="bg-surface rounded-xl shadow-sm border border-line text-center py-12">
            <FiShoppingCart className="mx-auto h-12 w-12 text-dim" />
            <h3 className="mt-2 text-sm font-medium text-content">No hay ordenes</h3>
            <p className="mt-1 text-sm text-dim">
              {statusFilter === 'ALL'
                ? 'No se encontraron ordenes en el sistema'
                : `No hay ordenes con estado "${getStatusLabel(statusFilter as OrderStatusEnum)}"`}
            </p>
          </div>
        ) : (
          <>
            {/* Vista mobile: tarjetas */}
            <div className="lg:hidden space-y-3">
              {paginatedOrders.map((order) => {
                const ar = receivableByOrderId.get(order.id);
                const pendiente = ar ? ar.amount - ar.paidAmount : 0;
                const cobrado = ar ? order.total - pendiente : order.total;
                return (
                  <div
                    key={order.id}
                    className="bg-surface rounded-xl shadow-sm border border-line p-4"
                    onClick={() => handleOrderClick(order)}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-content">#{order.id.slice(-6).toUpperCase()}</span>
                        <Badge className={getStatusColor(order.status)}>
                          {getStatusLabel(order.status)}
                        </Badge>
                      </div>
                      <span className="font-bold text-ok">{formatCurrency(Math.max(cobrado, 0))}</span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-dim mb-2">
                      {order.tableId ? (
                        <span className="flex items-center gap-1"><FiMapPin className="w-3 h-3" />{getTableName(order.tableId)}</span>
                      ) : (
                        <span>{order.orderType === 'takeaway' ? 'Para Llevar' : 'Delivery'}</span>
                      )}
                      <span>{order.items.length} {order.items.length === 1 ? 'item' : 'items'}</span>
                      <span>
                        {new Date(order.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={getPaymentStatusColor(order.paymentStatus || PaymentStatusEnum.PENDING)}>
                          {getPaymentStatusLabel(order.paymentStatus || PaymentStatusEnum.PENDING)}
                        </Badge>
                        <span className="text-xs text-dim">{getPaymentMethodLabel(order.paymentMethod)}</span>
                      </div>
                      {order.waiterId && (
                        <span className="text-xs text-brand flex items-center gap-1">
                          <FiUser className="w-3 h-3" />{getWaiterName(order.waiterId)}
                        </span>
                      )}
                    </div>

                    {pendiente > 0.01 && (
                      <div className="mt-2 text-xs text-accent bg-accent/10 rounded px-2 py-1">
                        Credito pendiente: {formatCurrency(pendiente)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Vista desktop: tabla con shared Table */}
            <div className="hidden lg:block bg-surface rounded-xl shadow-sm border border-line overflow-hidden">
              <Table<Order>
                data={paginatedOrders}
                columns={orderColumns}
                pageSize={PAGE_SIZE}
                headerStyles="bg-elevated"
                rowStyles="px-4 py-3 text-sm text-dim whitespace-nowrap"
                onRowMouseEnter={handleRowMouseEnter}
                onRowMouseLeave={handleRowMouseLeave}
              />
            </div>

            {/* Paginacion */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 px-2">
                <span className="text-sm text-dim">
                  {currentPage * PAGE_SIZE + 1}-{Math.min((currentPage + 1) * PAGE_SIZE, filteredOrders.length)} de {filteredOrders.length} ordenes
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setCurrentPage((p) => p - 1)}>
                    Anterior
                  </Button>
                  <span className="text-sm text-dim font-medium">
                    {currentPage + 1} / {totalPages}
                  </span>
                  <Button variant="outline" size="sm" disabled={currentPage >= totalPages - 1} onClick={() => setCurrentPage((p) => p + 1)}>
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Tooltip de hover con detalle de orden */}
      {hoveredOrder && (
        <div
          className="fixed z-50 bg-surface/95 backdrop-blur-md border border-line/50 rounded-xl shadow-2xl w-72 pointer-events-none animate-in fade-in duration-150"
          style={{ top: tooltipPos.top, left: tooltipPos.left }}
        >
          {/* Header */}
          <div className="px-3.5 pt-3 pb-2.5 border-b border-line/50">
            <div className="flex items-center justify-between mb-1">
              <span className="font-mono font-bold text-content text-sm">
                {getDisplayOrderNumber(hoveredOrder)}
              </span>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getStatusColor(hoveredOrder.status)}`}>
                {getStatusLabel(hoveredOrder.status)}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-dim">
              {hoveredOrder.tableId && (
                <span className="flex items-center gap-1">
                  <FiMapPin className="w-3 h-3 text-brand" />
                  {getTableName(hoveredOrder.tableId)}
                </span>
              )}
              {hoveredOrder.customerAlias && (
                <span className="flex items-center gap-1">
                  <FiUser className="w-3 h-3" />
                  {hoveredOrder.customerAlias}
                </span>
              )}
              <span>
                {new Date(hoveredOrder.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          {/* Items */}
          <div className="px-3.5 py-2.5">
            <p className="text-[10px] font-semibold text-dim uppercase tracking-wider mb-1.5">
              Productos ({hoveredOrder.items.length})
            </p>
            <div className="space-y-1 max-h-44 overflow-y-auto">
              {hoveredOrder.items.map((item, i) => (
                <div key={i} className="flex justify-between items-center gap-2 py-0.5">
                  <span className="text-xs text-content truncate flex-1">
                    <span className="font-semibold text-brand">{item.quantity}x</span>{' '}
                    {item.name}
                  </span>
                  <span className="text-xs font-medium text-dim whitespace-nowrap">
                    ${item.total.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2.5 bg-brand/5 rounded-b-xl border-t border-line/50 flex justify-between items-center">
            <span className="text-xs text-dim">{hoveredOrder.items.reduce((s, i) => s + i.quantity, 0)} items</span>
            <span className="text-sm font-bold text-brand">
              {formatCurrency(hoveredOrder.total)}
            </span>
          </div>
        </div>
      )}

      {/* Modal de Resumen de Orden */}
      <Modal
        isOpen={showOrderModal}
        onClose={handleCloseModal}
        className="max-w-2xl"
      >
        {selectedOrder && (
          <div className="p-6">
            {/* Header del Modal */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-bold text-content">
                  Resumen de Orden
                </h3>
                <p className="text-sm text-dim font-mono">
                  {getDisplayOrderNumber(selectedOrder)}
                </p>
              </div>
              <Badge className={getStatusColor(selectedOrder.status)}>
                {getStatusLabel(selectedOrder.status)}
              </Badge>
            </div>

            {/* Información de la Orden */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="bg-elevated p-4 rounded-lg">
                <h4 className="font-medium text-content mb-2">
                  Información General
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-dim">Fecha:</span>
                    <span className="text-content">
                      {formatDate(selectedOrder.createdAt, {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dim">Hora:</span>
                    <span className="text-content">
                      {new Date(selectedOrder.createdAt).toLocaleTimeString(
                        'es-ES',
                        {
                          hour: '2-digit',
                          minute: '2-digit',
                        },
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dim">Tipo:</span>
                    <span className="text-content">
                      {selectedOrder.tableId
                        ? getTableName(selectedOrder.tableId)
                        : selectedOrder.orderType === 'takeaway'
                          ? 'Para Llevar'
                          : 'Delivery'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-elevated p-4 rounded-lg">
                <h4 className="font-medium text-content mb-2">
                  Estado del Pago
                </h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-dim">Estado:</span>
                    <Badge
                      className={getPaymentStatusColor(
                        selectedOrder.paymentStatus ||
                          PaymentStatusEnum.PENDING,
                      )}
                    >
                      {getPaymentStatusLabel(
                        selectedOrder.paymentStatus ||
                          PaymentStatusEnum.PENDING,
                      )}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-dim">Método:</span>
                    <span className="text-content font-medium">
                      {getPaymentMethodLabel(selectedOrder.paymentMethod)}
                    </span>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span className="text-content">Total USD:</span>
                    <span className="text-ok">
                      {formatCurrency(selectedOrder.total)}
                    </span>
                  </div>
                </div>

                {/* Desglose de pagos con Bs */}
                {loadingPayments ? (
                  <div className="mt-3 pt-3 border-t border-line">
                    <div className="flex items-center gap-2 text-xs text-dim">
                      <div className="animate-spin rounded-full h-3 w-3 border-b border-dim"></div>
                      Cargando pagos...
                    </div>
                  </div>
                ) : selectedOrderPayments.length > 0 ? (
                  <div className="mt-3 pt-3 border-t border-line space-y-2">
                    <p className="text-xs font-semibold text-dim uppercase tracking-wide">
                      Detalle de pagos
                    </p>
                    {selectedOrderPayments.map((payment, idx) => (
                      <div
                        key={idx}
                        className="bg-surface rounded-lg border border-line p-2.5 space-y-1"
                      >
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-medium text-content">
                            {getPaymentMethodLabel(payment.method)}
                          </span>
                          <span className="text-xs font-bold text-ok">
                            {formatCurrency(payment.amount)}
                          </span>
                        </div>
                        {payment.bcvRate && (
                          <div className="flex justify-between text-xs text-dim">
                            <span>Tasa BCV:</span>
                            <span className="font-medium text-dim">
                              Bs {payment.bcvRate.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / USD
                            </span>
                          </div>
                        )}
                        {payment.expectedAmountBS && (
                          <div className="flex justify-between text-xs text-dim">
                            <span>Monto en Bs:</span>
                            <span className="font-bold text-brand">
                              Bs {payment.expectedAmountBS.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}
                        {payment.transactionId && (
                          <div className="flex justify-between text-xs text-dim">
                            <span>Referencia:</span>
                            <span className="font-mono font-medium text-dim text-right break-all">
                              {payment.transactionId}
                            </span>
                          </div>
                        )}
                        {payment.notes && (
                          <div className="text-xs text-dim italic">
                            {payment.notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Elementos de la Orden */}
            <div className="mb-6">
              <h4 className="font-medium text-content mb-3">
                Elementos del Pedido
              </h4>
              <div className="border border-line rounded-lg overflow-hidden">
                <div className="divide-y divide-line">
                  {selectedOrder.items.map((item, index) => (
                    <div
                      key={index}
                      className="p-4 flex justify-between items-center"
                    >
                      <div className="flex-1">
                        <h5 className="font-medium text-content">
                          {item.name}
                        </h5>
                        <p className="text-sm text-dim">
                          Cantidad: {item.quantity} x{' '}
                          {formatCurrency(item.unitPrice)}
                        </p>
                        {item.notes && (
                          <p className="text-sm text-dim mt-1">
                            Nota: {item.notes}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-content">
                          {formatCurrency(item.total)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Total */}
            <div className="border-t border-line pt-4">
              <div className="flex justify-between items-center">
                <span className="text-lg font-medium text-content">
                  Total Final:
                </span>
                <span className="text-xl font-bold text-ok">
                  {formatCurrency(selectedOrder.total)}
                </span>
              </div>
            </div>

            {/* Botón de Cerrar */}
            <div className="mt-6 flex justify-end">
              <Button variant="outline" onClick={handleCloseModal}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
