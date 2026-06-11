'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from '@/shared/ui/AppLink/AppLink';
import { Card, CardContent } from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import { Button } from '@/components/shared/button/Button';
import Table from '@/components/shared/Table';
import type { ColumnDef } from '@tanstack/react-table';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import { useMergeAccounts, useDeleteAccountsReceivable } from '@/hooks/useAccountsReceivable';
import { InvoiceStatusEnum } from '@/shared';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Merge,
  Eye,
  Trash2,
  User,
  X,
} from 'lucide-react';
import WhatsAppSendButton from './WhatsAppSendButton';

const SUPERADMIN_EMAIL = 'jofelvi07@gmail.com';

interface AccountsReceivableListProps {
  accounts: AccountReceivable[];
  tab: string;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('es-VE', { style: 'currency', currency: 'USD' }).format(amount);

const formatDate = (date: Date) =>
  new Date(date).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });

const formatDateTime = (date: Date | string) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatRelative = (date: Date | string): string => {
  const d = new Date(date);
  const diffMs = Date.now() - d.getTime();
  if (isNaN(d.getTime()) || diffMs < 0) return formatDateTime(d);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'hace un momento';
  if (mins < 60) return `hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `hace ${days} ${days === 1 ? 'dia' : 'dias'}`;
  return formatDateTime(d).slice(0, 10);
};

const getStatusBadge = (status: InvoiceStatusEnum) => {
  switch (status) {
    case InvoiceStatusEnum.PAID:
      return <Badge variant="success">Pagado</Badge>;
    case InvoiceStatusEnum.PENDING:
      return <Badge variant="destructive">Pendiente</Badge>;
    case InvoiceStatusEnum.PARTIALLY_PAID:
      return <Badge variant="warning">Parcial</Badge>;
    case InvoiceStatusEnum.OVERDUE:
      return <Badge variant="destructive">Vencido</Badge>;
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
};

type HoverItem = { name: string; quantity: number; total: number };
type HoverPreview = {
  account: AccountReceivable;
  items: HoverItem[];
  totalItems: number;
  loading: boolean;
};

export default function AccountsReceivableList({ accounts, tab }: AccountsReceivableListProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const isSuperAdmin = session?.user?.email === SUPERADMIN_EMAIL;
  const mergeAccountsMutation = useMergeAccounts();
  const deleteAccountMutation = useDeleteAccountsReceivable();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountReceivable | null>(null);
  const isMerging = mergeAccountsMutation.isPending;
  const canSelect = tab !== 'history';

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await deleteAccountMutation.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const [hoverPreview, setHoverPreview] = useState<HoverPreview | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedAccounts = accounts.filter((a) => selected.has(a.id));
  const canMerge = selected.size >= 2;

  // Cuentas seleccionables (todas excepto consolidadas, que ya son agrupacion)
  const selectableIds = useMemo(
    () =>
      canSelect
        ? accounts.filter((a) => !a.isMerged).map((a) => a.id)
        : [],
    [accounts, canSelect],
  );
  const allSelected =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selected.has(id));
  const someSelected =
    selectableIds.some((id) => selected.has(id)) && !allSelected;

  const toggleAll = () => {
    setSelected((prev) => {
      if (allSelected) {
        const next = new Set(prev);
        for (const id of selectableIds) next.delete(id);
        return next;
      }
      const next = new Set(prev);
      for (const id of selectableIds) next.add(id);
      return next;
    });
  };

  const computeTooltipPos = (e: React.MouseEvent<HTMLElement>, itemsLen: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const tooltipWidth = 320;
    const tooltipHeight = Math.min(420, 140 + itemsLen * 28);
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 12;
    let left = rect.right + 10;
    if (left + tooltipWidth > viewportWidth - margin) {
      left = Math.max(margin, rect.left - tooltipWidth - 10);
    }
    let top = rect.top + rect.height / 2 - tooltipHeight / 2;
    if (top + tooltipHeight > viewportHeight - margin) {
      top = viewportHeight - tooltipHeight - margin;
    }
    if (top < margin) top = margin;
    return { top, left };
  };

  const handleRowEnter = (
    e: React.MouseEvent<HTMLElement>,
    account: AccountReceivable,
  ) => {
    const items: HoverItem[] = ((account as Record<string, unknown>).orderItems as HoverItem[] | undefined) || [];
    setTooltipPos(computeTooltipPos(e, items.length || 1));
    setHoverPreview({
      account,
      items,
      totalItems: items.reduce((s, i) => s + i.quantity, 0),
      loading: false,
    });
  };

  const handleRowLeave = () => {
    setHoverPreview(null);
  };

  const mergeNames = [...new Set(selectedAccounts.map((a) => a.customerName))].join(' + ');
  const mergeTotal = selectedAccounts.reduce((s, a) => s + (a.amount - a.paidAmount), 0);

  const openMergeModal = () => {
    if (!canMerge) return;
    setMergeError(null);
    setShowMergeModal(true);
  };

  const confirmMerge = async () => {
    setMergeError(null);
    try {
      const data = await mergeAccountsMutation.mutateAsync([...selected]) as { id?: string };
      setSelected(new Set());
      setShowMergeModal(false);
      if (data?.id) {
        router.push(`/private/accounts-receivable/${data.id}`);
      }
    } catch (err) {
      setMergeError(err instanceof Error ? err.message : 'Error al unificar las cuentas');
    }
  };

  const columns = useMemo<ColumnDef<AccountReceivable>[]>(() => {
    const cols: ColumnDef<AccountReceivable>[] = [];

    if (canSelect) {
      cols.push({
        id: 'select',
        header: () => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleAll();
            }}
            disabled={selectableIds.length === 0}
            title={allSelected ? 'Quitar selección' : 'Marcar todas'}
            className={`shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
              selectableIds.length === 0
                ? 'border-transparent cursor-default opacity-30'
                : allSelected
                  ? 'bg-brand border-brand'
                  : someSelected
                    ? 'bg-brand/40 border-brand'
                    : 'border-line hover:border-brand/50 bg-surface'
            }`}
          >
            {allSelected ? (
              <Check className="w-3 h-3 text-white" strokeWidth={3} />
            ) : someSelected ? (
              <span className="w-2.5 h-0.5 bg-white rounded-full" />
            ) : null}
          </button>
        ),
        cell: ({ row }) => {
          const receivable = row.original;
          // Permitir seleccionar consolidadas: el backend las "aplana" al merge
          // (toma sus mergedAccountIds/mergedOrderIds, agrega los nuevos, y crea
          // una nueva consolidada que reemplaza a la vieja). Solo se excluyen
          // las absorbidas (isMerged) que ya pertenecen a otra consolidada.
          const selectable = !receivable.isMerged;
          const isSelected = selected.has(receivable.id);
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (selectable) toggle(receivable.id);
              }}
              disabled={!selectable}
              className={`shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                !selectable
                  ? 'border-transparent cursor-default opacity-30'
                  : isSelected
                    ? 'bg-brand border-brand'
                    : 'border-line hover:border-brand/50 bg-surface'
              }`}
            >
              {isSelected && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
            </button>
          );
        },
      });
    }

    cols.push(
      {
        accessorKey: 'invoiceNumber',
        header: 'Factura',
        cell: ({ row }) => {
          const receivable = row.original;
          return (
            <Link
              href={PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE_DETAILS(receivable.id)}
              className="flex items-center gap-2 group"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shadow-sm shrink-0 ${
                  receivable.isConsolidated
                    ? 'bg-gradient-to-br from-brand/60 to-brand'
                    : 'bg-gradient-to-br from-brand/40 to-brand/60'
                }`}
              >
                {receivable.isConsolidated ? (
                  <Layers className="h-3.5 w-3.5 text-white" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-white" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-content text-sm group-hover:text-brand group-hover:underline truncate">
                  #{receivable.invoiceNumber}
                </span>
                {receivable.isConsolidated && (
                  <Badge variant="info" className="w-fit text-[10px] px-1 py-0 h-4 mt-0.5">
                    Unificada
                  </Badge>
                )}
              </div>
            </Link>
          );
        },
      },
      {
        accessorKey: 'customerName',
        header: 'Cliente',
        cell: ({ row }) => {
          const receivable = row.original;
          const customerHref = receivable.customerId
            ? PRIVATE_ROUTES.CUSTOMERS_DETAILS(receivable.customerId)
            : null;
          return (
            <div className="flex flex-col min-w-0 max-w-[180px]">
              {customerHref ? (
                <Link
                  href={customerHref}
                  onClick={(e) => e.stopPropagation()}
                  className="font-medium text-content text-sm truncate hover:text-brand hover:underline"
                  title={receivable.customerName}
                >
                  {receivable.customerName}
                </Link>
              ) : (
                <span
                  className="font-medium text-content text-sm truncate"
                  title={receivable.customerName}
                >
                  {receivable.customerName}
                </span>
              )}
              {receivable.description && (
                <span
                  className="text-xs text-dim truncate"
                  title={receivable.description}
                >
                  {receivable.description}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Fecha',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-content text-sm">
            {formatDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => {
          const receivable = row.original;
          const pending = receivable.amount - receivable.paidAmount;
          const isOverdue =
            new Date(receivable.dueDate) < new Date() && pending > 0;
          return (
            <div className="flex flex-col items-start gap-1">
              {getStatusBadge(receivable.status)}
              {isOverdue && (
                <Badge variant="destructive" className="text-[10px]">
                  Vencido
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'amount',
        header: 'Montos',
        cell: ({ row }) => {
          const receivable = row.original;
          const pending = receivable.amount - receivable.paidAmount;
          return (
            <div className="flex flex-col text-right">
              <span className="font-bold text-content text-sm">
                {formatCurrency(receivable.amount)}
              </span>
              {receivable.paidAmount > 0 && (
                <span className="text-[11px] text-ok">
                  Pagado: {formatCurrency(receivable.paidAmount)}
                </span>
              )}
              {pending > 0 && (
                <span className="text-[11px] text-danger">
                  Debe: {formatCurrency(pending)}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const receivable = row.original;
          const lastSent = receivable.lastNotificationAt;
          return (
            <div
              className="flex items-center gap-1 justify-end"
              onClick={(e) => e.stopPropagation()}
            >
              {lastSent && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-ok bg-ok/10 border border-ok/30 px-1.5 py-0.5 rounded-full whitespace-nowrap"
                  title={`WhatsApp enviado: ${formatDateTime(lastSent)}`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {formatRelative(lastSent)}
                </span>
              )}
              <WhatsAppSendButton account={receivable} />
              <Link
                href={PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE_DETAILS(receivable.id)}
              >
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0 flex items-center justify-center shrink-0"
                  title="Ver detalle"
                >
                  <Eye className="w-3.5 h-3.5" />
                </Button>
              </Link>
              {isSuperAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0 flex items-center justify-center shrink-0 border-danger/40 text-danger hover:bg-danger/10"
                  title="Eliminar cuenta"
                  onClick={() => setDeleteTarget(receivable)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          );
        },
      },
    );

    return cols;
  }, [canSelect, selected, selectableIds, allSelected, someSelected]);

  return (
    <>
      <div className="relative">
        {/* VISTA MOBILE: Tarjetas (visible solo hasta md) */}
        <div className="md:hidden space-y-3 pb-28">
          {accounts.map((receivable) => {
            const pending = receivable.amount - receivable.paidAmount;
            const progress = receivable.amount > 0
              ? Math.min(Math.round((receivable.paidAmount / receivable.amount) * 100), 100)
              : 0;
            const isOverdue = new Date(receivable.dueDate) < new Date() && pending > 0;
            const isSelected = selected.has(receivable.id);
            const selectable = canSelect && !receivable.isMerged;

            return (
              <div key={receivable.id} className="flex items-center gap-2">
                {canSelect && (
                  <button
                    type="button"
                    onClick={() => selectable && toggle(receivable.id)}
                    disabled={!selectable}
                    className={`shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all ${
                      !selectable
                        ? 'border-transparent cursor-default opacity-50'
                        : isSelected
                          ? 'bg-brand border-brand'
                          : 'border-line hover:border-brand/50 bg-surface'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                  </button>
                )}

                <Link
                  href={PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE_DETAILS(receivable.id)}
                  className="flex-1 min-w-0 group/card"
                >
                  <Card className={`bg-surface/90 backdrop-blur-sm shadow-md transition-all duration-200 ${
                    isSelected ? 'border-brand bg-elevated/30' : 'border-line/50'
                  }`}>
                    <CardContent className="p-4">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start gap-3 w-full">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm shrink-0 mt-0.5 ${
                            receivable.isConsolidated
                              ? 'bg-gradient-to-br from-brand/60 to-brand'
                              : 'bg-gradient-to-br from-brand/40 to-brand/60'
                          }`}>
                            {receivable.isConsolidated
                              ? <Layers className="h-5 w-5 text-white" />
                              : <FileText className="h-5 w-5 text-white" />
                            }
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <h3 className="font-bold text-content text-sm sm:text-base truncate">
                                #{receivable.invoiceNumber}
                              </h3>
                              {receivable.isConsolidated && (
                                <Badge variant="info">Unificada</Badge>
                              )}
                              {getStatusBadge(receivable.status)}
                              {isOverdue && <Badge variant="destructive">Vencido</Badge>}
                            </div>
                            <div className="flex items-center gap-1.5 text-dim text-sm mb-1">
                              <User className="w-3.5 h-3.5 shrink-0 text-brand" />
                              <span className="truncate">{receivable.customerName}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand">
                              <span className="flex items-center gap-1.5">
                                <Calendar className="w-3 h-3 shrink-0" />
                                Creada: {formatDate(receivable.createdAt)}
                              </span>
                              <span className={`flex items-center gap-1.5 ${isOverdue ? 'text-danger font-medium' : ''}`}>
                                <Calendar className="w-3 h-3 shrink-0" />
                                Vence: {formatDate(receivable.dueDate)}
                              </span>
                              {receivable.lastNotificationAt && (
                                <span
                                  className="flex items-center gap-1.5 text-ok"
                                  title={`WhatsApp enviado: ${formatDateTime(receivable.lastNotificationAt)}`}
                                >
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  WhatsApp: {formatRelative(receivable.lastNotificationAt)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-end justify-between border-t border-line/50 pt-3">
                          <div className="flex-1">
                            <p className="text-lg font-bold text-content leading-none mb-1">
                              {formatCurrency(receivable.amount)}
                            </p>
                            <div className="flex gap-2 text-xs">
                              {receivable.paidAmount > 0 && (
                                <span className="text-ok font-medium">Pagado: {formatCurrency(receivable.paidAmount)}</span>
                              )}
                              {pending > 0 && (
                                <span className="text-danger font-medium">Debe: {formatCurrency(pending)}</span>
                              )}
                            </div>
                          </div>
                          <div className="w-16">
                            <div className="w-full bg-elevated/60 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  progress >= 100
                                    ? 'bg-gradient-to-r from-ok to-ok'
                                    : progress > 50
                                      ? 'bg-gradient-to-r from-brand to-brand'
                                      : progress > 0
                                        ? 'bg-gradient-to-r from-accent to-accent'
                                        : 'bg-dim/30'
                                }`}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <p className="text-[10px] text-brand text-right mt-0.5">{progress}%</p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>

                <div className="flex flex-col gap-1 mt-2">
                  <WhatsAppSendButton account={receivable} />
                  {isSuperAdmin && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0 flex items-center justify-center border-danger/40 text-danger hover:bg-danger/10"
                      title="Eliminar"
                      onClick={() => setDeleteTarget(receivable)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* VISTA DESKTOP: Tabla (md en adelante) */}
        <div className="hidden md:block bg-surface/90 backdrop-blur-sm shadow-xl rounded-2xl border border-line overflow-hidden w-full">
          <Table
            data={accounts}
            columns={columns}
            pageSize={20}
            headerStyles="bg-elevated/50 border-b border-line shadow-sm whitespace-nowrap"
            rowStyles="px-3 py-2.5 text-sm text-dim"
            onRowMouseEnter={handleRowEnter}
            onRowMouseLeave={handleRowLeave}
          />
        </div>
      </div>

      {/* Tooltip de hover con detalle de la cuenta (estilo orders) */}
      {hoverPreview && (
        <div
          className="fixed z-50 bg-surface/95 backdrop-blur-md border border-line/50 rounded-xl shadow-2xl w-80 pointer-events-none animate-in fade-in duration-150"
          style={{ top: tooltipPos.top, left: tooltipPos.left }}
        >
          <div className="px-3.5 pt-3 pb-2.5 border-b border-line/50">
            <div className="flex items-center justify-between mb-1 gap-2">
              <span className="font-mono font-bold text-content text-sm truncate">
                #{hoverPreview.account.invoiceNumber}
              </span>
              {hoverPreview.account.isConsolidated && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-brand/40 text-brand bg-brand/10 shrink-0">
                  Unificada
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs text-dim">
              <span className="flex items-center gap-1 truncate">
                <User className="w-3 h-3 text-brand shrink-0" />
                <span className="truncate">{hoverPreview.account.customerName}</span>
              </span>
              <span className="flex items-center gap-1 shrink-0">
                <Calendar className="w-3 h-3 shrink-0" />
                {formatDate(hoverPreview.account.createdAt)}
              </span>
            </div>
            {hoverPreview.account.lastNotificationAt && (
              <div className="flex items-center gap-1 text-[11px] text-ok mt-1.5">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>
                  Último WhatsApp: {formatRelative(hoverPreview.account.lastNotificationAt)}
                </span>
              </div>
            )}
          </div>

          <div className="px-3.5 py-2.5">
            {hoverPreview.loading ? (
              <div className="flex items-center justify-center py-3 text-dim text-xs gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Cargando productos...
              </div>
            ) : hoverPreview.items.length === 0 ? (
              <p className="text-xs text-dim text-center py-2">
                Sin productos asociados
              </p>
            ) : (
              <>
                <p className="text-[10px] font-semibold text-dim uppercase tracking-wider mb-1.5">
                  Productos ({hoverPreview.items.length})
                </p>
                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {hoverPreview.items.map((item, i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center gap-2 py-0.5"
                    >
                      <span className="text-xs text-content truncate flex-1">
                        <span className="font-semibold text-brand">
                          {item.quantity}x
                        </span>{' '}
                        {item.name}
                      </span>
                      <span className="text-xs font-medium text-dim whitespace-nowrap">
                        {formatCurrency(item.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="px-3.5 py-2.5 bg-brand/5 rounded-b-xl border-t border-line/50 flex justify-between items-center">
            <span className="text-xs text-dim">
              {hoverPreview.totalItems} {hoverPreview.totalItems === 1 ? 'item' : 'items'}
            </span>
            <span className="text-sm font-bold text-brand">
              {formatCurrency(hoverPreview.account.amount)}
            </span>
          </div>
        </div>
      )}

      {/* ── Barra flotante de selección (mobile-first) ── */}
      {selected.size > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-40 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-auto">
          <div className="bg-surface/95 backdrop-blur-md rounded-2xl shadow-2xl border border-brand/30 p-3 sm:px-5 sm:py-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 rounded-full bg-brand/10 text-brand flex items-center justify-center font-bold text-sm shrink-0">
                {selected.size}
              </div>
              <span className="text-sm font-medium text-content flex-1 sm:flex-none">
                {selected.size === 1 ? 'cuenta seleccionada' : 'cuentas seleccionadas'}
              </span>
              <Button
                size="sm"
                onClick={openMergeModal}
                disabled={!canMerge || isMerging}
                className="bg-gradient-to-r from-brand to-brand-light hover:from-brand-light hover:to-brand text-white disabled:opacity-40 shadow-lg shrink-0"
              >
                <Merge className="w-4 h-4 mr-1.5" />
                Unificar
              </Button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="p-1.5 rounded-lg text-dim hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                title="Limpiar selección"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de Confirmación de Unificación ── */}
      {showMergeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => !isMerging && setShowMergeModal(false)}
        >
          <div
            className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl border border-line overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle para mobile (drag indicator) */}
            <div className="flex justify-center pt-3 pb-1 sm:hidden">
              <div className="w-10 h-1 bg-line rounded-full" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-brand/10 rounded-xl flex items-center justify-center shrink-0">
                  <Merge className="w-5 h-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-bold text-content text-base">Unificar Cuentas</h3>
                  <p className="text-xs text-dim">{selected.size} cuentas seleccionadas</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isMerging && setShowMergeModal(false)}
                disabled={isMerging}
                className="p-2 rounded-xl text-dim hover:text-content hover:bg-elevated transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 py-5 space-y-4">
              {/* Resumen */}
              <div className="bg-elevated/50 border border-line rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <span className="text-xs font-semibold text-dim uppercase tracking-wide">Cliente(s)</span>
                  <span className="text-sm font-semibold text-content text-right max-w-[60%]">{mergeNames || '—'}</span>
                </div>
                <div className="flex justify-between items-center border-t border-line/50 pt-3">
                  <span className="text-xs font-semibold text-dim uppercase tracking-wide">Total pendiente</span>
                  <span className="text-lg font-black text-brand">{formatCurrency(mergeTotal)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-dim uppercase tracking-wide">Cuentas a unir</span>
                  <div className="flex gap-1 flex-wrap justify-end">
                    {selectedAccounts.map(a => (
                      <span key={a.id} className="text-xs bg-brand/10 text-brand px-2 py-0.5 rounded-full font-mono">
                        #{a.invoiceNumber}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Aviso */}
              <div className="flex items-start gap-3 bg-accent/10 border border-accent/20 rounded-xl p-3">
                <AlertTriangle className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <p className="text-xs text-accent leading-relaxed">
                  Se creará una nueva <strong>cuenta consolidada</strong> que agrupa los montos de las cuentas seleccionadas. Las cuentas originales quedarán marcadas como unificadas.
                  {selectedAccounts.some((a) => a.isConsolidated) && (
                    <>
                      {' '}<strong>Si seleccionaste cuentas que ya eran consolidadas</strong>, se "aplanan": sus facturas individuales pasan a la nueva consolidada y la(s) consolidada(s) anterior(es) se elimina(n).
                    </>
                  )}
                </p>
              </div>

              {/* Error */}
              {mergeError && (
                <div className="flex items-start gap-3 bg-danger/10 border border-danger/20 rounded-xl p-3">
                  <X className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                  <p className="text-xs text-danger">{mergeError}</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex gap-3 px-5 pb-5 sm:pb-5 pb-safe">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowMergeModal(false)}
                disabled={isMerging}
              >
                Cancelar
              </Button>
              <Button
                className="flex-1 bg-gradient-to-r from-brand to-brand-light text-white shadow-lg shadow-brand/20"
                onClick={confirmMerge}
                disabled={isMerging}
              >
                {isMerging ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Unificando...
                  </>
                ) : (
                  <>
                    <Merge className="w-4 h-4 mr-2" />
                    Confirmar Unificación
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Modal confirmar eliminacion (solo superadmin) */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-danger/30 shadow-2xl p-6 max-w-sm w-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-danger/20 rounded-xl flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-danger" />
              </div>
              <div>
                <h3 className="font-bold text-content">Eliminar cuenta</h3>
                <p className="text-xs text-dim">Esta acción no se puede deshacer</p>
              </div>
            </div>
            <div className="bg-elevated rounded-xl p-3 mb-5 text-sm">
              <p className="font-semibold text-content truncate">#{deleteTarget.invoiceNumber}</p>
              <p className="text-dim truncate">{deleteTarget.customerName}</p>
              <p className="text-danger font-bold mt-1">
                {new Intl.NumberFormat('es-VE', { style: 'currency', currency: 'USD' }).format(deleteTarget.amount)}
              </p>
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteAccountMutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                className="flex-1 bg-danger text-white hover:bg-danger/90"
                onClick={handleDeleteConfirm}
                disabled={deleteAccountMutation.isPending}
              >
                {deleteAccountMutation.isPending ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Eliminando...</>
                ) : (
                  <><Trash2 className="w-4 h-4 mr-2" />Eliminar</>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
