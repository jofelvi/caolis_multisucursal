// app/pos/page.tsx
'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Order } from '@/modelTypes/order';
import { User } from '@/modelTypes/user';
import { usePOSData, usePendingVerificationOrders, useUpdateOrder, useDeleteOrder, useCancelOrderWithPin } from '@/hooks/useOrders';
import { useUserStore } from '@/shared/store/useUserStore';
import { useUpdateTable, useClaimTable } from '@/hooks/useTables';
import { UserRoleEnum } from '@/shared';
import { Button } from '@/components/shared/button/Button';
import { Card } from '@/components/shared/card/card';
import { PRIVATE_ROUTES } from '@/shared';
import {
  AlertCircle,
  ArrowRightLeft,
  ChefHat,
  Clock,
  Coffee,
  MapPin,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Users,
  Utensils,
  X,
  Pencil,
  Eraser,
} from 'lucide-react';
import Loader from '@/components/shared/Loader/Loader';
import { Table } from '@/modelTypes/table';
import { formatSmartTime } from '@/shared/utils/dateHelpers';
import { getDisplayOrderNumber } from '@/shared/utils/orderNumber';
import { PaymentStatusEnum, TableStatusEnum } from '@/shared';

interface TableWithOrder extends Table {
  currentOrder?: Order | null;
}

export default function POSPage() {
  const router = useRouter();
  const { data: posData, isLoading: isPOSLoading, refetch: refetchPOSData } = usePOSData();
  const { data: pendingVerificationOrders = [] } = usePendingVerificationOrders();
  const updateOrder = useUpdateOrder();
  const deleteOrder = useDeleteOrder();
  const updateTable = useUpdateTable();
  const claimTable = useClaimTable();
  const cancelOrderWithPin = useCancelOrderWithPin();
  const currentUser = useUserStore((s) => s.user);

  const [transferOrder, setTransferOrder] = useState<Order | null>(null);
  const [transferSourceTable, setTransferSourceTable] = useState<TableWithOrder | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [aliasOrder, setAliasOrder] = useState<Order | null>(null);
  const [aliasValue, setAliasValue] = useState('');
  const [isSavingAlias, setIsSavingAlias] = useState(false);
  const [orderToReject, setOrderToReject] = useState<Order | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [resetTarget, setResetTarget] = useState<{ order: Order; label: string } | null>(null);
  const [resetPin, setResetPin] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resetError, setResetError] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [verifyFilterWaiter, setVerifyFilterWaiter] = useState<string>('all');
  const [verifyFilterMethod, setVerifyFilterMethod] = useState<string>('all');

  const openAliasModal = (order: Order, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setAliasOrder(order);
    setAliasValue(order.customerAlias || '');
  };

  const saveAlias = async () => {
    if (!aliasOrder) return;
    setIsSavingAlias(true);
    try {
      await updateOrder.mutateAsync({
        id: aliasOrder.id,
        data: {
          customerAlias: aliasValue.trim() || null,
          updatedAt: new Date(),
        },
      });
      setAliasOrder(null);
      setAliasValue('');
      void refetchPOSData();
    } catch (err) {
      console.error('Error guardando alias:', err);
    } finally {
      setIsSavingAlias(false);
    }
  };


  const { tables, takeawayOrders, allUsers, waiters } = useMemo(() => {
    if (!posData) {
      return {
        tables: [] as TableWithOrder[],
        takeawayOrders: [] as Order[],
        allUsers: [] as User[],
        waiters: [] as User[],
      };
    }
    const { activeOrders = [], tables: allTables = [], users: usersData = [] } = posData as any;
    const ordersMap = new Map<string, Order>();
    const takeaway: Order[] = [];
    for (const order of activeOrders) {
      if (order.tableId) {
        if (order.paymentStatus !== 'paid') ordersMap.set(order.tableId, order);
      } else {
        takeaway.push(order);
      }
    }
    const enriched: TableWithOrder[] = allTables
      .map((t: any) => ({ ...t, id: t.id || t._id, currentOrder: ordersMap.get(t.id || t._id) || null }))
      .sort((a: any, b: any) => a.number - b.number);
    return {
      tables: enriched,
      takeawayOrders: takeaway,
      allUsers: usersData as User[],
      waiters: (usersData as User[]).filter((u) => u.role === UserRoleEnum.WAITER && u.isActive),
    };
  }, [posData]);

  const loading = isPOSLoading;

  // Refetch al volver a ser visible (ej: usuario regresa de otra tab)
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) void refetchPOSData();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refetchPOSData]);

  const openTransfer = (e: React.MouseEvent, table: TableWithOrder) => {
    e.stopPropagation();
    if (!table.currentOrder) return;
    setTransferSourceTable(table);
    setTransferOrder(table.currentOrder);
  };

  const closeTransfer = () => {
    setTransferSourceTable(null);
    setTransferOrder(null);
  };

  const handleTransferToTable = async (destTable: TableWithOrder) => {
    if (!transferOrder || !transferSourceTable || isTransferring) return;
    setIsTransferring(true);
    try {
      await Promise.all([
        updateOrder.mutateAsync({
          id: transferOrder.id,
          data: {
            tableId: destTable.id,
            sector: null,
            updatedAt: new Date(),
          },
        }),
        updateTable.mutateAsync({
          id: transferSourceTable.id,
          data: {
            orderId: null,
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
          },
        }),
        updateTable.mutateAsync({
          id: destTable.id,
          data: {
            orderId: transferOrder.id,
            status: TableStatusEnum.OCCUPIED,
            isAvailable: false,
          },
        }),
      ]);
      closeTransfer();
      void refetchPOSData();
    } catch {
      // silencioso
    } finally {
      setIsTransferring(false);
    }
  };



  // ── Fusionar órdenes ──
  const handleMergeIntoTableOrder = async (destTable: TableWithOrder) => {
    const sourceOrder = transferOrder;
    if (!sourceOrder || !destTable.currentOrder || isTransferring) return;
    if (sourceOrder.id === destTable.currentOrder.id) return;
    setIsTransferring(true);
    try {
      const destOrder = destTable.currentOrder;
      const mergedItems = [...destOrder.items, ...sourceOrder.items];
      const subtotal = mergedItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
      const serviceCharge = destOrder.waiterId ? Math.round(subtotal * 0.1 * 100) / 100 : destOrder.serviceCharge;
      const tax = 0;
      const total = subtotal + serviceCharge + tax;

      const promises: Promise<any>[] = [
        updateOrder.mutateAsync({
          id: destOrder.id,
          data: {
            items: mergedItems,
            subtotal,
            serviceCharge,
            tax,
            total,
            updatedAt: new Date(),
          },
        }),
        deleteOrder.mutateAsync(sourceOrder.id),
      ];

      if (transferSourceTable) {
        promises.push(
          updateTable.mutateAsync({
            id: transferSourceTable.id,
            data: {
              orderId: null,
              status: TableStatusEnum.ISAVAILABLE,
              isAvailable: true,
            },
          })
        );
      }

      await Promise.all(promises);
      closeTransfer();
      void refetchPOSData();
    } catch (err) {
      console.error('Error al fusionar ordenes:', err);
    } finally {
      setIsTransferring(false);
    }
  };

  const handleMergeIntoZoneOrder = async (destOrder: Order) => {
    const sourceOrder = transferOrder;
    if (!sourceOrder || isTransferring) return;
    if (sourceOrder.id === destOrder.id) return;
    setIsTransferring(true);
    try {
      const mergedItems = [...destOrder.items, ...sourceOrder.items];
      const subtotal = mergedItems.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
      const serviceCharge = destOrder.waiterId ? Math.round(subtotal * 0.1 * 100) / 100 : destOrder.serviceCharge;
      const tax = 0;
      const total = subtotal + serviceCharge + tax;

      const promises: Promise<any>[] = [
        updateOrder.mutateAsync({
          id: destOrder.id,
          data: {
            items: mergedItems,
            subtotal,
            serviceCharge,
            tax,
            total,
            updatedAt: new Date(),
          },
        }),
        deleteOrder.mutateAsync(sourceOrder.id),
      ];

      if (transferSourceTable) {
        promises.push(
          updateTable.mutateAsync({
            id: transferSourceTable.id,
            data: {
              orderId: null,
              status: TableStatusEnum.ISAVAILABLE,
              isAvailable: true,
            },
          })
        );
      }

      await Promise.all(promises);
      closeTransfer();
      void refetchPOSData();
    } catch (err) {
      console.error('Error al fusionar ordenes:', err);
    } finally {
      setIsTransferring(false);
    }
  };

  const tryClaimAndNavigate = async (tableId: string) => {
    if (!currentUser?.id) {
      router.push(`${PRIVATE_ROUTES.POS_ORDER}?tableId=${tableId}`);
      return;
    }
    try {
      await claimTable.mutateAsync({
        tableId,
        waiterId: currentUser.id,
        waiterName: currentUser.name ?? undefined,
      });
      router.push(`${PRIVATE_ROUTES.POS_ORDER}?tableId=${tableId}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo tomar la mesa. Intenta con otra.';
      alert(msg);
      void refetchPOSData();
    }
  };

  const handleTableClick = async (table: TableWithOrder) => {
    // Usar currentOrder.id (orden activa en memoria) en lugar de table.orderId
    // para evitar pasar ordenes en estado DELIVERED/PAID/CANCELLED
    const activeOrderId = table.currentOrder?.id;
    if (activeOrderId) {
      router.push(
        `${PRIVATE_ROUTES.POS_ORDER}?tableId=${table.id}&orderId=${activeOrderId}`,
      );
    } else {
      await tryClaimAndNavigate(table.id);
    }
  };
  const handleCreateNewOrder = async (tableId?: string) => {
    if (tableId) {
      await tryClaimAndNavigate(tableId);
    } else {
      router.push(PRIVATE_ROUTES.POS_ORDER);
    }
  };

  const handleViewOrder = (orderId: string) => {
    router.push(`${PRIVATE_ROUTES.POS_ORDER}?orderId=${orderId}`);
  };

  // Funciones helper para el estado de las mesas
  const getTableStatus = (table: TableWithOrder): 'free' | 'occupied' => {
    // Verificar currentOrder primero
    if (table.currentOrder) return 'occupied';

    // Si no hay currentOrder, verificar otros campos
    if (table.status === TableStatusEnum.OCCUPIED) return 'occupied';
    if (!table.isAvailable) return 'occupied';
    if (table.orderId) return 'occupied';

    return 'free';
  };

  const getAvailableTablesCount = (): number => {
    return tables.filter((table) => !table.orderId).length;
  };

  const getOrderStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'pending':
        return 'bg-accent/10 text-accent';
      case 'in_progress':
        return 'bg-brand/10 text-brand';
      case 'ready':
        return 'bg-ok/10 text-ok';
      case 'credit':
        return 'bg-elevated text-content';
      default:
        return 'bg-elevated text-content';
    }
  };

  const getOrderStatusText = (status: string) => {
    switch (status.toLowerCase()) {
      case 'pending':
        return 'Pendiente';
      case 'in_progress':
        return 'En Preparación';
      case 'ready':
        return 'Listo';
      case 'credit':
        return 'Crédito';
      default:
        return status;
    }
  };

  const getPaymentMethodLabel = (method?: string): string => {
    switch (method) {
      case 'CASH_USD': return 'Efectivo USD';
      case 'CASH_BS': return 'Efectivo Bs';
      case 'PAGO_MOVIL': return 'Pago Movil';
      case 'TRANSFER': return 'Transferencia';
      case 'CARD': return 'Tarjeta';
      default: return method ?? 'N/A';
    }
  };

  const handleVerifyOrder = (orderId: string) => {
    router.push(PRIVATE_ROUTES.POS_PAYMENT(orderId));
  };

  const openResetTable = (table: TableWithOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!table.currentOrder) return;
    setResetTarget({ order: table.currentOrder, label: `Mesa ${table.number}` });
    setResetPin('');
    setResetReason('');
    setResetError('');
  };


  const closeResetModal = () => {
    setResetTarget(null);
    setResetPin('');
    setResetReason('');
    setResetError('');
  };

  const handleResetOrder = async () => {
    if (!resetTarget?.order) return;
    if (!resetPin.trim() || resetPin.trim().length < 4) {
      setResetError('Ingresa un PIN valido (minimo 4 digitos)');
      return;
    }
    setResetError('');
    setIsResetting(true);
    try {
      await cancelOrderWithPin.mutateAsync({
        orderId: resetTarget.order.id,
        pin: resetPin.trim(),
        reason: resetReason.trim() || `Reset ${resetTarget.label} desde POS`,
        userId: currentUser?.id,
        userName: currentUser?.name,
      });
      closeResetModal();
      void refetchPOSData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      if (msg.includes('401') || msg.includes('403') || msg.toLowerCase().includes('pin')) {
        setResetError('PIN incorrecto');
      } else {
        setResetError(msg.slice(0, 150));
      }
    } finally {
      setIsResetting(false);
    }
  };

  const openRejectModal = (order: Order) => {
    setOrderToReject(order);
    setRejectionReason('');
  };

  const closeRejectModal = () => {
    setOrderToReject(null);
    setRejectionReason('');
  };

  const handleRejectPayment = async () => {
    if (!orderToReject) return;
    if (!rejectionReason.trim()) {
      alert('Ingresa un motivo del rechazo para que el mesonero sepa que corregir');
      return;
    }
    setIsRejecting(true);
    try {
      await updateOrder.mutateAsync({
        id: orderToReject.id,
        data: {
          paymentRejected: true,
          paymentRejectionReason: rejectionReason.trim(),
          paymentRejectedAt: new Date(),
          paymentStatus: PaymentStatusEnum.PENDING,
          pendingPayments: null,
          paymentProofUrls: null,
          paymentReference: null,
          paymentAmountBs: null,
          updatedAt: new Date(),
        },
      });
      closeRejectModal();
      void refetchPOSData();
    } catch (err) {
      console.error('Error al rechazar pago:', err);
      alert('No se pudo rechazar el pago');
    } finally {
      setIsRejecting(false);
    }
  };

  const getTableIcon = (capacity: number) => {
    if (capacity <= 2) return Users;
    if (capacity <= 4) return Coffee;
    if (capacity <= 6) return Utensils;
    return ChefHat;
  };

  if (loading) {
    return (
      <Loader fullScreen text="Cargando mesas..." size="lg" color="primary" />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4">
        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center shrink-0">
              <Utensils className="h-4 w-4 text-brand" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-content">Punto de Venta</h1>
              <p className="text-dim text-xs">
                {tables.length} mesas · {getAvailableTablesCount()} disponibles · Cap. {tables.reduce((sum, table) => sum + table.capacity, 0)}
              </p>
            </div>

            {/* Stats chips */}
            <div className="flex items-center gap-1.5 flex-wrap flex-1 justify-end">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-brand/10 text-brand rounded-full text-[11px] font-semibold">
                <Utensils className="w-3 h-3" />
                ${tables.reduce((sum, t) => sum + (t.currentOrder?.total || 0), 0).toFixed(2)}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-ok/10 text-ok rounded-full text-[11px] font-bold">
                Total: ${tables.reduce((sum, t) => sum + (t.currentOrder?.total || 0), 0).toFixed(2)}
              </span>
              <Button
                onClick={() => handleCreateNewOrder()}
                size="sm"
                className="h-8 ml-1"
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">Para Llevar</span>
                <Plus className="w-3 h-3 ml-1 sm:hidden" />
              </Button>
            </div>
          </div>
        </div>

        {/* Tables Grid */}
        <div>
          <h2 className="text-lg font-bold text-content mb-3 flex items-center">
            <MapPin className="w-5 h-5 mr-1.5 text-brand" />
            Mesas
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
            {tables.map((table) => {
              const TableIcon = getTableIcon(table.capacity);
              const tableStatus = getTableStatus(table);
              const isOccupied = tableStatus === 'occupied';
              const order = table.currentOrder;
              const staffId = order?.waiterId || order?.userId;
              const staff = staffId ? allUsers.find(u => u.id === staffId) : null;
              const alias = order?.customerAlias;
              const itemCount = order?.items?.reduce((sum, i) => sum + (i.quantity || 0), 0) ?? 0;

              return (
                <div key={table.id} className="relative group">
                  <Card
                    className={`cursor-pointer transition-all duration-200 overflow-hidden border-2 ${
                      isOccupied
                        ? 'bg-surface border-danger/20 hover:border-danger/50 hover:shadow-xl hover:shadow-danger/10'
                        : 'bg-surface border-brand/20 hover:border-brand/50 hover:shadow-xl hover:shadow-brand/10'
                    } hover:-translate-y-0.5`}
                    onClick={() => handleTableClick(table)}
                  >
                    {/* Header con gradiente */}
                    <div className={`relative px-3 py-2.5 ${
                      isOccupied
                        ? 'bg-gradient-to-r from-danger/10 via-danger/10 to-danger/10'
                        : 'bg-gradient-to-r from-brand/5 via-brand/5 to-brand/5'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm ${
                            isOccupied
                              ? 'bg-gradient-to-br from-danger to-danger'
                              : 'bg-gradient-to-br from-brand to-brand-light'
                          }`}>
                            <TableIcon className="w-5 h-5 text-white" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-content leading-tight">
                              Mesa {table.number}
                            </h3>
                            <div className="flex items-center gap-1 mt-0.5">
                              <Users className="w-2.5 h-2.5 text-dim" />
                              <span className="text-[10px] text-dim font-medium">
                                Cap. {table.capacity}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isOccupied && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (order) {
                                  router.push(`/private/orders/${order.id}/details`);
                                }
                              }}
                              className="w-7 h-7 bg-surface/80 backdrop-blur-sm group/btn hover:bg-brand border border-line rounded-full flex items-center justify-center transition-all shadow-sm"
                              title="Ver auditoría de impresión"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-brand group-hover/btn:text-white" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => openTransfer(e, table)}
                              className="w-7 h-7 bg-surface/80 backdrop-blur-sm group/btn hover:bg-brand border border-brand/20 rounded-full flex items-center justify-center transition-all shadow-sm"
                              title="Traspasar orden"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-brand group-hover/btn:text-white" />
                            </button>
                            {currentUser?.role === UserRoleEnum.ADMIN && (
                              <button
                                type="button"
                                onClick={(e) => openResetTable(table, e)}
                                className="w-7 h-7 bg-surface/80 backdrop-blur-sm group/btn hover:bg-danger border border-danger/20 rounded-full flex items-center justify-center transition-all shadow-sm"
                                title="Resetear mesa (borrar orden con PIN admin)"
                              >
                                <Eraser className="w-3.5 h-3.5 text-danger group-hover/btn:text-white" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Body */}
                    <div className="px-3 py-2 space-y-1.5">
                      {!isOccupied ? (
                        <div className="flex items-center justify-center py-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand/10 text-brand rounded-full text-[11px] font-semibold">
                            <span className="w-1.5 h-1.5 bg-brand rounded-full animate-pulse"></span>
                            Disponible
                          </span>
                        </div>
                      ) : order ? (
                        <>
                          {/* Total + status */}
                          <div className="flex items-center justify-between">
                            <span className="text-lg font-bold text-content">
                              ${order.total.toFixed(2)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wide ${getOrderStatusColor(order.status)}`}
                            >
                              {getOrderStatusText(order.status)}
                            </span>
                          </div>

                          {/* Mesonero */}
                          {staff && (
                            <div className="flex items-center gap-1 text-[11px] text-brand">
                              <UserCheck className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate font-semibold">{staff.name}</span>
                            </div>
                          )}

                          {/* Alias */}
                          <div className="flex items-center gap-1 text-[11px]">
                            {alias ? (
                              <button
                                type="button"
                                onClick={(e) => openAliasModal(order, e)}
                                className="flex items-center gap-1 text-brand hover:text-brand transition-colors min-w-0"
                                title="Editar alias"
                              >
                                <Users className="w-3 h-3 flex-shrink-0" />
                                <span className="truncate font-medium">{alias}</span>
                                <Pencil className="w-2.5 h-2.5 flex-shrink-0 opacity-60" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => openAliasModal(order, e)}
                                className="flex items-center gap-1 text-dim hover:text-brand transition-colors"
                                title="Agregar alias"
                              >
                                <Users className="w-3 h-3 flex-shrink-0" />
                                <span className="italic">+ alias</span>
                              </button>
                            )}
                          </div>

                          {/* Items + tiempo */}
                          <div className="flex items-center justify-between pt-1 border-t border-danger/20">
                            <span className="flex items-center gap-1 text-[10px] text-dim">
                              <Package className="w-2.5 h-2.5" />
                              <span className="font-medium">{itemCount} {itemCount === 1 ? 'item' : 'items'}</span>
                            </span>
                            <span className="flex items-center gap-0.5 text-[10px] text-dim">
                              <Clock className="w-2.5 h-2.5" />
                              {formatSmartTime(order.createdAt)}
                            </span>
                          </div>

                          {/* Indicador de pago rechazado */}
                          {order.paymentRejected && (
                            <div className="mt-1 px-2 py-1 bg-danger/10 border border-danger/30 rounded-md">
                              <div className="flex items-start gap-1">
                                <AlertCircle className="w-3 h-3 text-danger flex-shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-[10px] font-bold text-danger leading-tight">
                                    Pago rechazado
                                  </p>
                                  {order.paymentRejectionReason && (
                                    <p className="text-[9px] text-danger/70 leading-tight truncate">
                                      {order.paymentRejectionReason}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      ) : null}
                    </div>
                  </Card>

                  {/* Hover preview con productos (solo desktop, mesa ocupada) */}
                  {isOccupied && order && order.items && order.items.length > 0 && (
                    <div className="hidden md:block absolute top-full left-1/2 -translate-x-1/2 mt-2 w-64 z-50 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 pointer-events-none">
                      <div className="bg-surface rounded-xl shadow-2xl border border-line overflow-hidden">
                        <div className="px-3 py-2 bg-elevated border-b border-line">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold font-mono text-content">Mesa {table.number} · {getDisplayOrderNumber(order)}</span>
                            <span className="text-xs font-bold text-brand">${order.total.toFixed(2)}</span>
                          </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="flex items-start justify-between gap-2 px-3 py-2 border-b border-line last:border-b-0 text-xs"
                            >
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <span className="font-bold text-brand flex-shrink-0">
                                  {item.quantity}×
                                </span>
                                <span className="text-dim truncate">
                                  {item.name}
                                </span>
                              </div>
                              <span className="text-dim font-medium flex-shrink-0">
                                ${(item.quantity * item.unitPrice).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>


        {/* Takeaway Orders Section */}
        {takeawayOrders.length > 0 && (
          <div className="mt-6">
            <h2 className="text-lg font-bold text-content mb-3 flex items-center">
              <Package className="w-5 h-5 mr-1.5 text-brand" />
              Para Llevar
              <span className="ml-2 px-2 py-0.5 bg-accent/10 text-accent text-xs font-medium rounded-full">
                {takeawayOrders.length}
              </span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
              {takeawayOrders.map((order) => (
                <Card
                  key={order.id}
                  className="cursor-pointer hover:shadow-lg transition-all duration-200 bg-surface border border-accent/20 hover:border-accent/50 overflow-hidden"
                  onClick={() => handleViewOrder(order.id)}
                >
                  <div className="p-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 bg-gradient-to-r from-accent to-accent rounded-lg flex items-center justify-center flex-shrink-0">
                        <ShoppingBag className="w-4.5 h-4.5 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-mono font-semibold text-content truncate">
                          {getDisplayOrderNumber(order)}
                        </h3>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${getOrderStatusColor(order.status)}`}
                        >
                          {getOrderStatusText(order.status)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-accent text-sm">
                        ${order.total.toFixed(2)}
                      </span>
                      <span className="text-dim">
                        {order.items.length} items • {formatSmartTime(order.createdAt)}
                      </span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Pending Verification Orders Section */}
        {pendingVerificationOrders.length > 0 && (() => {
          // Opciones disponibles (solo las que aparecen en pagos por verificar)
          const verifyWaiterOptions = Array.from(
            new Map(
              pendingVerificationOrders
                .filter((o) => o.waiterId)
                .map((o) => [o.waiterId!, waiters.find((w) => w.id === o.waiterId)?.name ?? 'Sin nombre']),
            ).entries(),
          ).sort((a, b) => a[1].localeCompare(b[1]));

          const verifyMethodOptions = Array.from(
            new Set(
              pendingVerificationOrders.flatMap((o) =>
                o.pendingPayments && o.pendingPayments.length > 0
                  ? o.pendingPayments.map((p) => p.method).filter(Boolean)
                  : [o.paymentMethod].filter(Boolean),
              ) as string[],
            ),
          ).sort();

          const filteredVerificationOrders = pendingVerificationOrders.filter((o) => {
            if (verifyFilterWaiter !== 'all' && o.waiterId !== verifyFilterWaiter) return false;
            if (verifyFilterMethod !== 'all') {
              const orderMethods = o.pendingPayments && o.pendingPayments.length > 0
                ? o.pendingPayments.map((p) => p.method)
                : [o.paymentMethod];
              if (!orderMethods.includes(verifyFilterMethod)) return false;
            }
            return true;
          });

          const hasActiveFilter = verifyFilterWaiter !== 'all' || verifyFilterMethod !== 'all';

          return (
          <div className="mt-6">
            <h2 className="text-lg font-bold text-content mb-3 flex items-center">
              <ShieldCheck className="w-5 h-5 mr-1.5 text-accent" />
              Pagos por Verificar
              <span className="ml-2 px-2 py-0.5 bg-accent/10 text-accent text-xs font-medium rounded-full">
                {hasActiveFilter
                  ? `${filteredVerificationOrders.length} / ${pendingVerificationOrders.length}`
                  : pendingVerificationOrders.length}
              </span>
            </h2>

            {/* Filtros */}
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <select
                value={verifyFilterWaiter}
                onChange={(e) => setVerifyFilterWaiter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-surface border border-line rounded-lg text-content focus:border-accent focus:outline-none"
              >
                <option value="all">Todos los mesoneros</option>
                {verifyWaiterOptions.map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
              <select
                value={verifyFilterMethod}
                onChange={(e) => setVerifyFilterMethod(e.target.value)}
                className="px-3 py-1.5 text-xs bg-surface border border-line rounded-lg text-content focus:border-accent focus:outline-none"
              >
                <option value="all">Todos los pagos</option>
                {verifyMethodOptions.map((m) => (
                  <option key={m} value={m}>{getPaymentMethodLabel(m)}</option>
                ))}
              </select>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => { setVerifyFilterWaiter('all'); setVerifyFilterMethod('all'); }}
                  className="px-3 py-1.5 text-xs text-dim hover:text-content underline"
                >
                  Limpiar
                </button>
              )}
            </div>

            {filteredVerificationOrders.length === 0 ? (
              <div className="p-4 text-center text-sm text-dim bg-surface/40 border border-line rounded-lg">
                No hay pagos que coincidan con los filtros.
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredVerificationOrders.map((order) => {
                const waiter = waiters.find(w => w.id === order.waiterId);
                return (
                  <Card
                    key={order.id}
                    className="bg-surface border border-accent/20 overflow-hidden"
                  >
                    <div className="p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-mono font-bold text-content">
                            {getDisplayOrderNumber(order)}
                          </span>
                          {order.tableName && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-elevated text-dim rounded-full text-[10px] font-semibold">
                              <Utensils className="w-3 h-3" />
                              {order.tableName}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex px-2 py-0.5 bg-accent/15 text-accent rounded-full text-[10px] font-semibold">
                          Por Verificar
                        </span>
                      </div>

                      {waiter && (
                        <div className="flex items-center gap-1 text-xs text-dim mb-2">
                          <UserCheck className="w-3 h-3" />
                          <span>{waiter.name}</span>
                        </div>
                      )}

                      {/* Pagos registrados por mesonero */}
                      {order.pendingPayments && order.pendingPayments.length > 0 ? (
                        <div className="space-y-2 mb-2">
                          {order.pendingPayments.map((payment, pIdx) => (
                            <div key={pIdx} className="p-2 bg-surface/60 rounded-lg border border-line">
                              <div className="flex items-center gap-2 text-xs mb-1">
                                <span className="px-2 py-0.5 bg-elevated text-dim rounded font-medium">
                                  {getPaymentMethodLabel(payment.method)}
                                </span>
                                {payment.reference && (
                                  <span className="text-dim">Ref: {payment.reference}</span>
                                )}
                                <span className="ml-auto font-bold text-accent">
                                  Bs. {payment.amountBs.toFixed(2)}
                                </span>
                              </div>
                              {payment.pagoMovilPhone && (
                                <div className="text-[10px] text-dim flex gap-2 flex-wrap">
                                  <span>Tel: <strong>{payment.pagoMovilPhone}</strong></span>
                                  <span>CI: <strong>{payment.pagoMovilCedula}</strong></span>
                                  {payment.pagoMovilBanco && <span>Banco: <strong>{payment.pagoMovilBanco}</strong></span>}
                                </div>
                              )}
                              {payment.proofUrls && payment.proofUrls.length > 0 && (
                                <div className="flex gap-1 mt-1">
                                  {payment.proofUrls.map((url, imgIdx) => (
                                    <a key={imgIdx} href={url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                                      <img src={url} alt={`Comprobante`} className="w-10 h-10 object-cover rounded border border-line hover:border-accent" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 mb-2 text-xs flex-wrap">
                            <span className="px-2 py-0.5 bg-elevated text-dim rounded font-medium">
                              {getPaymentMethodLabel(order.paymentMethod ?? undefined)}
                            </span>
                            {order.paymentReference && (
                              <span className="text-dim">
                                Ref: {order.paymentReference}
                              </span>
                            )}
                          </div>
                          {order.pagoMovilPhone && (
                            <div className="mb-2 p-2 bg-elevated rounded-lg text-[10px] text-dim space-y-0.5">
                              <div className="flex gap-2">
                                <span>Tel: <strong className="text-content">{order.pagoMovilPhone}</strong></span>
                                <span>CI: <strong className="text-content">{order.pagoMovilCedula}</strong></span>
                              </div>
                              {order.pagoMovilBanco && (
                                <div>Banco: <strong className="text-content">{order.pagoMovilBanco}</strong></div>
                              )}
                            </div>
                          )}
                          {order.paymentProofUrls && order.paymentProofUrls.length > 0 && (
                            <div className="mb-2 flex gap-1.5 overflow-x-auto">
                              {order.paymentProofUrls.map((url, idx) => (
                                <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                                  <img src={url} alt={`Comprobante ${idx + 1}`} className="w-14 h-14 object-cover rounded-lg border border-line hover:border-accent transition-colors" />
                                </a>
                              ))}
                            </div>
                          )}
                        </>
                      )}

                      {(order.tipAmount ?? 0) > 0 && (
                        <div className="mb-2 flex items-center justify-between text-[11px] px-2 py-1 rounded-md bg-accent/10 border border-accent/20">
                          <span className="text-dim">Propina</span>
                          <span className="font-semibold text-accent">
                            ${(order.tipAmount ?? 0).toFixed(2)}
                            {order.bcvRate ? (
                              <span className="ml-1 text-dim font-normal">
                                · Bs. {((order.tipAmount ?? 0) * order.bcvRate).toFixed(2)}
                              </span>
                            ) : null}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <span className="text-lg font-bold text-accent">
                            ${order.total.toFixed(2)}
                          </span>
                          {order.paymentAmountBs ? (
                            <span className="ml-2 text-xs text-dim">
                              Bs. {order.paymentAmountBs.toFixed(2)}
                            </span>
                          ) : order.bcvRate ? (
                            <span className="ml-2 text-xs text-dim">
                              Bs. {(order.total * order.bcvRate).toFixed(2)}
                            </span>
                          ) : null}
                          {(order.tipAmount ?? 0) > 0 && (
                            <span className="ml-2 text-[10px] text-ok font-semibold">
                              + ${(order.tipAmount ?? 0).toFixed(2)} prop
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRejectModal(order)}
                            className="px-2.5 py-1.5 bg-surface border border-danger/30 text-danger hover:bg-danger/10 text-xs font-bold rounded-lg transition-all shadow-sm flex items-center gap-1"
                            title="Rechazar pago — el mesonero podra corregir y volver a enviar"
                          >
                            <X className="w-3.5 h-3.5" />
                            Rechazar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyOrder(order.id)}
                            className="px-3 py-1.5 bg-gradient-to-r from-ok to-ok hover:from-ok hover:to-ok text-white text-xs font-bold rounded-lg transition-all shadow-sm"
                          >
                            Verificar y Cobrar
                          </button>
                        </div>
                      </div>

                      {order.bcvRate && (
                        <p className="text-[10px] text-dim mt-1">
                          Tasa: {order.bcvRate.toFixed(2)} Bs/$ • {formatSmartTime(order.createdAt)}
                        </p>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
            )}
          </div>
          );
        })()}

        {/* ── Modal de Traspaso ── */}
        {transferOrder && transferSourceTable && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-line">
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-brand" />
                  <div>
                    <h2 className="text-base font-bold text-content">Traspasar Orden</h2>
                    <p className="text-xs text-dim">
                      Mesa {transferSourceTable.number} → destino
                      <span className="ml-1 font-medium text-brand">
                        #{transferOrder.id.slice(-6).toUpperCase()}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeTransfer}
                  className="p-1.5 rounded-lg text-dim hover:text-dim hover:bg-elevated transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Mesas disponibles */}
                <div>
                  <h3 className="text-xs font-semibold text-dim uppercase tracking-wide mb-2 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5" />
                    Mesas disponibles
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {tables
                      .filter(t => t.id !== transferSourceTable.id && getTableStatus(t) === 'free')
                      .map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => void handleTransferToTable(t)}
                          disabled={isTransferring}
                          className="flex flex-col items-center gap-1 p-3 bg-ok/10 hover:bg-ok/15 border border-ok/30 hover:border-ok/50 rounded-xl transition-all disabled:opacity-50"
                        >
                          <Utensils className="w-5 h-5 text-ok" />
                          <span className="text-sm font-bold text-content">Mesa {t.number}</span>
                          <span className="text-[10px] text-ok">Cap. {t.capacity}</span>
                        </button>
                      ))}
                    {tables.filter(t => t.id !== transferSourceTable.id && getTableStatus(t) === 'free').length === 0 && (
                      <p className="col-span-3 text-sm text-dim text-center py-2">No hay mesas disponibles</p>
                    )}
                  </div>
                </div>

                {/* Fusionar con mesa ocupada */}
                {tables.filter(t => t.id !== transferSourceTable.id && getTableStatus(t) === 'occupied' && t.currentOrder).length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-dim uppercase tracking-wide mb-2 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      Fusionar con mesa ocupada
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      {tables
                        .filter(t => t.id !== transferSourceTable.id && getTableStatus(t) === 'occupied' && t.currentOrder)
                        .map(t => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => void handleMergeIntoTableOrder(t)}
                            disabled={isTransferring}
                            className="flex flex-col items-center gap-1 p-3 bg-brand/10 hover:bg-brand/15 border border-brand/30 hover:border-brand/50 rounded-xl transition-all disabled:opacity-50"
                          >
                            <Package className="w-5 h-5 text-brand" />
                            <span className="text-sm font-bold text-content">Mesa {t.number}</span>
                            <span className="text-[10px] text-brand">${(t.currentOrder?.total || 0).toFixed(2)}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

              </div>

              {isTransferring && (
                <div className="p-3 border-t border-line flex items-center justify-center gap-2 text-sm text-dim">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-brand"></div>
                  Traspasando...
                </div>
              )}
            </div>
          </div>
        )}


        {/* Empty state */}
        {tables.length === 0 && (
          <div className="text-center py-12">
            <div className="w-24 h-24 bg-elevated border border-line rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Utensils className="w-12 h-12 text-dim" />
            </div>
            <h3 className="text-xl font-semibold text-content mb-2">
              No hay mesas configuradas
            </h3>
            <p className="text-dim max-w-md mx-auto">
              No se encontraron mesas en el sistema. Puedes crear una orden para
              llevar mientras tanto.
            </p>
            <Button
              onClick={() => handleCreateNewOrder()}
              className="mt-6 bg-gradient-to-r from-brand/10 to-ok/5 hover:from-brand/10 hover:to-ok/5 text-white"
            >
              <ShoppingBag className="w-4 h-4 mr-2" />
              Crear Orden Para Llevar
            </Button>
          </div>
        )}
      </div>

      {/* Modal Alias */}
      {aliasOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setAliasOrder(null)}>
          <div className="bg-surface rounded-2xl shadow-2xl p-5 w-80 max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 bg-gradient-to-br from-brand/10 to-brand/5 rounded-lg flex items-center justify-center">
                <Users className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="font-bold text-content text-sm">Alias del Cliente</h3>
                <p className="text-[10px] text-dim">Identificacion rapida de la mesa/orden</p>
              </div>
            </div>
            <input
              type="text"
              value={aliasValue}
              onChange={(e) => setAliasValue(e.target.value)}
              placeholder="Ej: Juan, Mesa del fondo, Cumpleaños..."
              className="w-full rounded-xl border border-line px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30/30 focus:border-brand mb-4"
              autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') void saveAlias(); }}
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => setAliasOrder(null)}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                className="flex-1 bg-gradient-to-r from-brand/10 to-brand/5 text-white"
                onClick={() => void saveAlias()}
                disabled={isSavingAlias}
              >
                {isSavingAlias ? 'Guardando...' : 'Guardar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rechazo de Pago */}
      {orderToReject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={closeRejectModal}
        >
          <div
            className="bg-surface rounded-2xl shadow-2xl p-5 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-gradient-to-br from-danger/10 to-danger/5 rounded-xl flex items-center justify-center flex-shrink-0">
                <X className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-content text-base">Rechazar Pago</h3>
                <p className="text-xs text-dim">
                  Orden #{orderToReject.id.slice(-6).toUpperCase()} · ${orderToReject.total.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-accent/10 border border-accent/25 rounded-lg p-3 mb-4 text-xs text-accent">
              <p className="font-semibold mb-1">Que pasa al rechazar?</p>
              <ul className="list-disc list-inside space-y-0.5 text-accent">
                <li>El comprobante y monto reportado se eliminan</li>
                <li>El mesonero recibe el motivo del rechazo</li>
                <li>El mesonero podra subir nuevamente el pago corregido</li>
              </ul>
            </div>

            <label className="block text-xs font-semibold text-dim mb-1.5">
              Motivo del rechazo <span className="text-danger">*</span>
            </label>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ej: Comprobante ilegible, monto no coincide, referencia ya usada, banco incorrecto..."
              rows={3}
              className="w-full rounded-xl border border-line px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-danger/30/30 focus:border-danger resize-none mb-4"
              autoFocus
            />

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={closeRejectModal}
                disabled={isRejecting}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                className="flex-1 bg-gradient-to-r from-danger/10 to-danger/5 hover:from-danger/10 hover:to-danger/5 text-white"
                onClick={() => void handleRejectPayment()}
                disabled={isRejecting || !rejectionReason.trim()}
              >
                {isRejecting ? 'Rechazando...' : 'Rechazar pago'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Resetear orden (mesa o zona) — soft delete + liberar mesa si aplica */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-danger/30">
            <div className="p-5 border-b border-line bg-gradient-to-r from-danger/10 to-transparent rounded-t-xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-danger/20 rounded-xl flex items-center justify-center">
                  <Eraser className="w-5 h-5 text-danger" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-content">
                    Resetear {resetTarget.label}
                  </h2>
                  <p className="text-xs text-dim mt-0.5">
                    La orden sera eliminada (borrado logico){resetTarget.order.tableId ? ' y la mesa liberada' : ''}
                  </p>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-elevated rounded-lg p-3 border border-line text-sm">
                <div className="flex justify-between">
                  <span className="text-dim">Orden:</span>
                  <span className="text-content font-mono">
                    {getDisplayOrderNumber(resetTarget.order)}
                  </span>
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-dim">Total:</span>
                  <span className="text-content font-bold">
                    ${resetTarget.order.total.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-dim">Items:</span>
                  <span className="text-content">
                    {resetTarget.order.items?.reduce((s, i) => s + (i.quantity || 0), 0) ?? 0}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-dim uppercase mb-1.5">
                  PIN de administrador *
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={resetPin}
                  onChange={(e) => {
                    setResetPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                    if (resetError) setResetError('');
                  }}
                  placeholder="••••••"
                  className="w-full px-3 py-2.5 bg-elevated border border-line rounded-lg text-content text-lg tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-danger/50"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-dim uppercase mb-1.5">
                  Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="Ej: cliente se fue, error al tomar orden..."
                  className="w-full px-3 py-2 bg-elevated border border-line rounded-lg text-content text-sm focus:outline-none focus:ring-2 focus:ring-danger/30"
                />
              </div>

              {resetError && (
                <div className="flex items-center gap-2 p-2 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-line flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={closeResetModal}
                disabled={isResetting}
              >
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={handleResetOrder}
                disabled={isResetting || !resetPin.trim()}
              >
                {isResetting ? 'Reseteando...' : 'Resetear'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
