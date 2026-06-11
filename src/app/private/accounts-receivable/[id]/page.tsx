'use client';

import { use, useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import { Button } from '@/components/shared/button/Button';
import Link from 'next/link';
import { InvoiceStatusEnum } from '@/shared';
import { useAccountsReceivableRecord } from '@/hooks/useAccountsReceivable';
import { useCustomer } from '@/hooks/useCustomers';
import { orderKeys } from '@/hooks/useOrders';
import { usePayments } from '@/hooks/usePayments';
import { api } from '@/services/api/apiClient';
import { Order } from '@/modelTypes/order';
import { getDisplayOrderNumber } from '@/shared/utils/orderNumber';
import InvoiceReadOnlyView from '@/features/invoices/InvoiceReadOnlyView';
import RecordPaymentButton from '@/features/accountsReceivable/RecordPaymentButton';
import PrintPrecuentaButton from '@/features/accountsReceivable/PrintPrecuentaButton';
import PDFDownloadButton from '@/features/invoices/PDFDownloadButton';
import ShareWhatsAppButton from '@/features/accountsReceivable/ShareWhatsAppButton';
import UnmergeButton from '@/features/accountsReceivable/UnmergeButton';
import WhatsappStatusBadge from '@/features/accountsReceivable/WhatsappStatusBadge';
import {
  ArrowLeft,
  Calendar,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  Eye,
  FileText,
  Hash,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShoppingBag,
  TrendingUp,
  User,
  Users,
  Wallet,
  Banknote,
  Clock,
  UserCheck,
  MessageSquare,
} from 'lucide-react';

interface AccountReceivableDetailsPageProps {
  params: Promise<{ id: string }>;
}

export default function AccountReceivableDetailsPage({
  params,
}: AccountReceivableDetailsPageProps) {
  const { id } = use(params);

  const { data: accountReceivable } = useAccountsReceivableRecord(id || '');
  const { data: customer } = useCustomer(accountReceivable?.customerId || '');
  const { data: allPayments = [] } = usePayments();

  // Todos los hooks deben declararse antes de cualquier early return (Rules of Hooks).

  // Orden IDs a cargar: si es consolidada usa mergedOrderIds, sino solo orderId.
  const orderIds = useMemo<string[]>(() => {
    if (!accountReceivable) return [];
    if (accountReceivable.isConsolidated && accountReceivable.mergedOrderIds?.length) {
      return accountReceivable.mergedOrderIds.filter(Boolean);
    }
    return accountReceivable.orderId ? [accountReceivable.orderId] : [];
  }, [accountReceivable]);

  const orderQueries = useQueries({
    queries: orderIds.map((oid) => ({
      queryKey: orderKeys.detail(oid),
      queryFn: () => api.get<Order>(`/api/orders/${oid}`),
      enabled: !!oid,
    })),
  });

  const orders = useMemo<Order[]>(() => {
    return orderQueries
      .map((q) => q.data)
      .filter((o): o is Order => !!o);
  }, [orderQueries]);

  const orderIdSet = useMemo(() => new Set(orderIds), [orderIds]);

  const accountPayments = useMemo(() => {
    if (!accountReceivable) return [];
    return allPayments
      .filter((p) => {
        const matchesOrder = p.orderId && orderIdSet.has(p.orderId);
        const matchesAccount = p.orderId === id;
        const matchesNote = p.notes?.includes(id || '');
        return matchesOrder || matchesAccount || matchesNote;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [allPayments, accountReceivable, id, orderIdSet]);

  if (!accountReceivable) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg font-semibold text-content">Cargando cuenta...</p>
        </div>
      </div>
    );
  }

  // Orden sintetica combinada para impresion de cuentas unificadas (o unica si N=1)
  const mergedOrder: Order | undefined = orders.length > 1 ? {
    ...orders[0],
    items: orders.flatMap((o) => o.items),
    subtotal: orders.reduce((s, o) => s + o.subtotal, 0),
    serviceCharge: orders.reduce((s, o) => s + (o.serviceCharge ?? 0), 0),
    total: orders.reduce((s, o) => s + o.total, 0),
  } : orders[0];

  const firstOrder = orders[0];

  // invoiceDetails is not available through React Query hooks currently
  const invoiceDetails = null;

  // Formato de fecha largo para headers de seccion del PDF
  const longDate = (d: Date | string) =>
    new Date(d).toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

  // Items para PDF: si hay multiples ordenes, insertar un row "header"
  // (quantity: -1) al inicio de cada grupo con el numero legible + fecha
  // + cliente (si hay alias/nombre por orden).
  // El pdfGenerator detecta quantity === -1 y renderiza colspan 4.
  const invoiceItems = orders.length > 1
    ? (() => {
        // Ordenar por fecha ascendente para agrupar cronologicamente
        const sorted = [...orders].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
        return sorted.flatMap((o) => {
          const displayNumber = getDisplayOrderNumber(o);
          const dateStr = longDate(o.createdAt);
          const alias = o.customerAlias?.trim();
          const headerText = alias
            ? `Factura ${displayNumber}  ·  ${dateStr}  ·  Cliente: ${alias}`
            : `Factura ${displayNumber}  ·  ${dateStr}`;
          return [
            {
              description: headerText,
              quantity: -1,
              unitPrice: 0,
              total: 0,
            },
            ...o.items.map((item) => ({
              description: item.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
            })),
          ];
        });
      })()
    : mergedOrder?.items.map((item) => ({
        description: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.total,
      })) ?? [];

  // Build fallback invoice object for display
  const fallbackInvoice = {
    id: accountReceivable.id,
    invoiceNumber: orders.length > 1
      ? `${accountReceivable.invoiceNumber} (Consolidada ${orders.length} ords)`
      : accountReceivable.invoiceNumber,
    customerName: accountReceivable.customerName,
    customerId: accountReceivable.customerId,
    status: accountReceivable.status,
    items: invoiceItems,
    subtotal: mergedOrder?.subtotal ?? accountReceivable.amount,
    tax: mergedOrder?.tax ?? 0,
    total: accountReceivable.amount,
    createdAt: accountReceivable.createdAt,
    dueDate: accountReceivable.dueDate,
  } as Parameters<typeof PDFDownloadButton>[0]['invoice'];

  const getMethodLabel = (method: string): string => {
    const labels: Record<string, string> = {
      CASH_USD: 'Efectivo USD',
      CASH_BS: 'Efectivo Bs',
      CARD: 'Tarjeta',
      TRANSFER: 'Transferencia',
      PAGO_MOVIL: 'Pago Movil',
    };
    return labels[method] || method;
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

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-VE', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('es-VE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const pendingAmount = accountReceivable.amount - accountReceivable.paidAmount;
  const isOverdue =
    new Date(accountReceivable.dueDate) < new Date() && pendingAmount > 0;
  const progressPercent = Math.min(
    Math.round(
      (accountReceivable.paidAmount / accountReceivable.amount) * 100,
    ),
    100,
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="container mx-auto px-4 py-6 max-w-5xl">
        {/* Header */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-2xl border border-line/50 shadow-lg p-4 sm:p-5 mb-6">
          {/* Fila superior: volver + titulo + estado */}
          <div className="flex items-center gap-3 mb-4">
            <Link href="/private/accounts-receivable">
              <Button variant="ghost" size="sm" className="shrink-0 px-2">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div className="w-10 h-10 bg-brand/20 rounded-xl flex items-center justify-center shadow-lg shadow-brand/20 shrink-0">
              <FileText className="h-5 w-5 text-brand" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold bg-gradient-to-r from-brand to-brand-light bg-clip-text text-transparent truncate">
                #{accountReceivable.invoiceNumber}
              </h1>
              <p className="text-brand/80 text-xs">
                {accountReceivable.customerName} · Cuenta por cobrar
              </p>
            </div>
            <div className="shrink-0">
              {getStatusBadge(accountReceivable.status)}
            </div>
          </div>

          {/* Separador */}
          <div className="border-t border-line/50 mb-3" />

          {/* Acciones uniformes */}
          <div className="flex flex-wrap gap-2 [&_button]:h-9 [&_button]:text-xs [&_button]:font-medium">
            {firstOrder && (
              <Link href={`/private/pos/receipt/${firstOrder.id}`}>
                <Button variant="outline" size="sm">
                  <Eye className="w-3.5 h-3.5 mr-1.5" />
                  Ver Factura
                </Button>
              </Link>
            )}
            {mergedOrder && (
              <PrintPrecuentaButton
                order={mergedOrder}
                customerName={accountReceivable.customerName}
              />
            )}
            {(invoiceDetails || mergedOrder) && (
              <PDFDownloadButton
                invoice={invoiceDetails?.invoice ?? fallbackInvoice}
                customer={customer}
                size="sm"
                showPreview={false}
              />
            )}
            {(invoiceDetails || mergedOrder) && (
              <ShareWhatsAppButton
                invoice={invoiceDetails?.invoice ?? fallbackInvoice}
                customer={customer}
                phone={customer?.phone}
                accountId={id}
              />
            )}
            <RecordPaymentButton
              accountId={id}
              orderId={accountReceivable.orderId ?? null}
              amount={accountReceivable.amount}
              paidAmount={accountReceivable.paidAmount}
            />
            <Link href={`/private/accounts-receivable/${id}/edit`}>
              <Button variant="outline" size="sm">
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Editar
              </Button>
            </Link>
            {accountReceivable.isConsolidated && accountReceivable.mergedAccountIds && (
              <UnmergeButton
                accountId={id}
                mergedCount={accountReceivable.mergedAccountIds.length}
              />
            )}
          </div>

          {/* Estado del ultimo envio WhatsApp (si existe) */}
          <div className="mt-3">
            <WhatsappStatusBadge accountId={id} />
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-4 shadow-md">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-brand/20 rounded-lg flex items-center justify-center">
                <ClipboardList className="h-4 w-4 text-brand" />
              </div>
              <span className="text-xs font-medium text-brand">Estado</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {getStatusBadge(accountReceivable.status)}
              {isOverdue && <Badge variant="destructive">Vencido</Badge>}
            </div>
          </div>

          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-4 shadow-md">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-brand/20 rounded-lg flex items-center justify-center">
                <CircleDollarSign className="h-4 w-4 text-brand" />
              </div>
              <span className="text-xs font-medium text-brand">Total</span>
            </div>
            <p className="text-xl font-bold text-content truncate">
              {formatCurrency(accountReceivable.amount)}
            </p>
          </div>

          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-ok/20 p-4 shadow-md">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-ok/20 rounded-lg flex items-center justify-center">
                <Wallet className="h-4 w-4 text-ok" />
              </div>
              <span className="text-xs font-medium text-ok">Pagado</span>
            </div>
            <p className="text-xl font-bold text-ok truncate">
              {formatCurrency(accountReceivable.paidAmount)}
            </p>
          </div>

          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-danger/20 p-4 shadow-md">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-danger/20 rounded-lg flex items-center justify-center">
                <CreditCard className="h-4 w-4 text-danger" />
              </div>
              <span className="text-xs font-medium text-danger">Pendiente</span>
            </div>
            <p className="text-xl font-bold text-danger truncate">
              {formatCurrency(pendingAmount)}
            </p>
          </div>
        </div>

        {/* Payment Progress */}
        <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-4 shadow-md mb-6">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-brand" />
              <span className="text-sm font-semibold text-content">Progreso de Pago</span>
            </div>
            <span className="text-sm font-bold text-content">{progressPercent}%</span>
          </div>
          <div className="w-full bg-elevated/60 rounded-full h-2.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                progressPercent >= 100
                  ? 'bg-ok'
                  : progressPercent > 50
                    ? 'bg-brand'
                    : progressPercent > 0
                      ? 'bg-accent'
                      : 'bg-elevated'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-brand/80 mt-1.5">
            <span>Pagado: {formatCurrency(accountReceivable.paidAmount)}</span>
            <span>Pendiente: {formatCurrency(pendingAmount)}</span>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Account Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Account Details Card */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
              <CardHeader className="border-b border-line/50 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <Hash className="h-5 w-5 text-brand" />
                  Detalles de la Cuenta
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-brand/20 rounded-lg flex items-center justify-center shrink-0">
                      <FileText className="h-4 w-4 text-brand" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-brand">N° Factura</p>
                      <p className="font-semibold text-content">
                        {accountReceivable.invoiceNumber}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-accent/20 rounded-lg flex items-center justify-center shrink-0">
                      <Calendar className="h-4 w-4 text-accent" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-accent">Vencimiento</p>
                      <p className={`font-semibold ${isOverdue ? 'text-danger' : 'text-content'}`}>
                        {formatDate(accountReceivable.dueDate)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-brand/20 rounded-lg flex items-center justify-center shrink-0">
                      <Calendar className="h-4 w-4 text-brand" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-brand">Creacion</p>
                      <p className="font-semibold text-content">
                        {formatDate(accountReceivable.createdAt)}
                      </p>
                    </div>
                  </div>

                  {accountReceivable.updatedAt && (
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 bg-gradient-to-br from-brand/10 to-brand/5 rounded-lg flex items-center justify-center shrink-0">
                        <Calendar className="h-4 w-4 text-white" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-brand">Actualizado</p>
                        <p className="font-semibold text-content">
                          {formatDate(accountReceivable.updatedAt)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {accountReceivable.description && (
                  <div className="mt-5 bg-gradient-to-br from-page/60 to-elevated/60 p-4 rounded-xl border border-line/50">
                    <p className="text-xs font-medium text-brand mb-1">Descripcion</p>
                    <p className="text-sm text-content leading-relaxed">
                      {accountReceivable.description}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Order Information */}
            {orders.length > 0 && (
              <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
                <CardHeader className="border-b border-brand/20 pb-4">
                  <CardTitle className="text-content flex items-center gap-2 text-lg">
                    <ShoppingBag className="h-5 w-5 text-brand" />
                    {orders.length > 1 ? `Ordenes Asociadas (${orders.length})` : 'Orden Asociada'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  {orders.map((ord) => (
                    <div key={ord.id} className="bg-brand/10 p-4 rounded-xl border border-brand/20">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-content text-sm">
                          #{ord.id.slice(-8).toUpperCase()}
                        </span>
                        <span className="font-bold text-content">
                          {formatCurrency(ord.total)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-brand mb-2">
                        <span>{formatDate(ord.createdAt)}</span>
                        {ord.tableName && <Badge variant="info">{ord.tableName}</Badge>}
                        <Badge variant="secondary" className="capitalize">{ord.status.replace('_', ' ')}</Badge>
                      </div>
                      {ord.waiterName && (
                        <div className="flex items-center gap-1.5 text-xs text-accent mb-2">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-medium">Mesonero: {ord.waiterName}</span>
                        </div>
                      )}
                      {ord.items.length > 0 && (
                        <div className="space-y-0.5 text-xs text-dim">
                          {ord.items.map((item, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>{item.quantity}x {item.name}</span>
                              <span className="text-dim">${item.total.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {ord.notes && (
                        <div className="mt-2 flex items-start gap-1.5 text-xs bg-elevated/60 rounded-lg px-2.5 py-2 border border-line/40">
                          <MessageSquare className="w-3.5 h-3.5 text-dim shrink-0 mt-0.5" />
                          <span className="text-dim italic">{ord.notes}</span>
                        </div>
                      )}
                      <div className="mt-2">
                        <Link href={`/private/orders/${ord.id}`}>
                          <Button variant="outline" size="sm" className="w-full text-xs h-7">
                            Ver Detalles
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Historial de Abonos */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-ok/20">
              <CardHeader className="border-b border-ok/20 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <Banknote className="h-5 w-5 text-ok" />
                  Historial de Abonos ({accountPayments.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                {accountPayments.length === 0 ? (
                  <div className="text-center py-6">
                    <div className="w-12 h-12 bg-elevated rounded-full flex items-center justify-center mx-auto mb-3">
                      <Banknote className="h-6 w-6 text-dim" />
                    </div>
                    <p className="text-sm text-dim font-medium">Sin abonos registrados</p>
                    <p className="text-xs text-dim mt-1">Los pagos parciales o totales apareceran aqui</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {accountPayments.map((payment) => {
                      const payDate = new Date(payment.createdAt);
                      const isValidDate = !isNaN(payDate.getTime());
                      return (
                        <div
                          key={payment.id}
                          className="flex items-center justify-between p-3 bg-ok/10 rounded-xl border border-ok/20"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 bg-ok/20 rounded-lg flex items-center justify-center shrink-0">
                              <Wallet className="h-4 w-4 text-ok" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ok text-sm">
                                  {formatCurrency(payment.amount)}
                                </span>
                                <Badge variant="info" className="text-[10px]">
                                  {getMethodLabel(payment.method)}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1 text-xs text-ok/70 mt-0.5">
                                <Clock className="w-3 h-3" />
                                {isValidDate ? payDate.toLocaleString('es-VE', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }) : 'Fecha no disponible'}
                              </div>
                              {payment.bcvRate && payment.bcvRate > 0 && (
                                <p className="text-[10px] text-ok/60 mt-0.5">
                                  Tasa: Bs. {payment.bcvRate.toFixed(2)}
                                  {payment.expectedAmountBS ? ` · Bs. ${payment.expectedAmountBS.toFixed(2)}` : ''}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Total abonado */}
                    <div className="border-t border-ok/30 pt-3 mt-3 flex items-center justify-between">
                      <span className="text-sm font-medium text-ok">Total abonado</span>
                      <span className="text-lg font-bold text-ok">
                        {formatCurrency(accountPayments.reduce((sum, p) => sum + p.amount, 0))}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Customer Info */}
          <div className="space-y-6">
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 hover:shadow-xl hover:-translate-y-0">
              <CardHeader className="border-b border-line/50 pb-4">
                <CardTitle className="text-content flex items-center gap-2 text-lg">
                  <User className="h-5 w-5 text-brand" />
                  Cliente
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                {/* Customer Avatar & Name */}
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-brand/20 rounded-full flex items-center justify-center shadow-lg shadow-brand/20">
                    <span className="text-brand font-bold text-lg">
                      {accountReceivable.customerName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-content text-lg truncate">
                      {accountReceivable.customerName}
                    </p>
                    {customer?.id && (
                      <p className="text-xs text-brand truncate">
                        ID: {customer.id.slice(0, 10)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Contact Info */}
                {customer && (
                  <div className="space-y-3 pt-2 border-t border-line/50">
                    {customer.phone && (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-ok/20 rounded-lg flex items-center justify-center shrink-0">
                          <Phone className="h-3.5 w-3.5 text-ok" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-brand">Telefono</p>
                          <p className="text-sm font-medium text-content truncate">
                            {customer.phone}
                          </p>
                        </div>
                      </div>
                    )}

                    {customer.email && (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-brand/20 rounded-lg flex items-center justify-center shrink-0">
                          <Mail className="h-3.5 w-3.5 text-brand" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-brand">Email</p>
                          <p className="text-sm font-medium text-content truncate">
                            {customer.email}
                          </p>
                        </div>
                      </div>
                    )}

                    {customer.identificationType && customer.identificationId && (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-brand/20 rounded-lg flex items-center justify-center shrink-0">
                          <Hash className="h-3.5 w-3.5 text-brand" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-brand">Identificacion</p>
                          <p className="text-sm font-medium text-content">
                            {customer.identificationType}-{customer.identificationId}
                          </p>
                        </div>
                      </div>
                    )}

                    {customer.address && (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-accent/20 rounded-lg flex items-center justify-center shrink-0">
                          <MapPin className="h-3.5 w-3.5 text-accent" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs text-brand">Direccion</p>
                          <p className="text-sm font-medium text-content truncate">
                            {customer.address}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="pt-3 border-t border-line/50 space-y-2">
                  <Link
                    href={`/private/accounts-receivable?customerId=${accountReceivable.customerId}`}
                  >
                    <Button variant="outline" size="sm" className="w-full">
                      <Users className="w-4 h-4 mr-1.5" />
                      Ver Todas sus Cuentas
                    </Button>
                  </Link>
                  <Link
                    href={`/private/customers/${accountReceivable.customerId}`}
                  >
                    <Button variant="ghost" size="sm" className="w-full">
                      <User className="w-4 h-4 mr-1.5" />
                      Ver Perfil
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Factura Asociada — modo lectura */}
        <div className="mt-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 bg-accent/20 rounded-lg flex items-center justify-center">
              <FileText className="h-4 w-4 text-accent" />
            </div>
            <h2 className="text-lg font-bold text-content">
              Factura Asociada
            </h2>
          </div>
          {invoiceDetails ? (
            <InvoiceReadOnlyView invoiceDetails={invoiceDetails} />
          ) : (
            <Card className="bg-surface/90 backdrop-blur-sm border-line/50 shadow-md hover:shadow-md hover:-translate-y-0">
              <CardContent className="py-10 text-center">
                <div className="w-14 h-14 bg-elevated border border-line rounded-full flex items-center justify-center mx-auto mb-3">
                  <FileText className="h-7 w-7 text-dim" />
                </div>
                <p className="text-dim font-medium">
                  No se encontro una factura asociada
                </p>
                <p className="text-brand text-sm mt-1">
                  Factura #{accountReceivable.invoiceNumber}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
