'use client';
export const dynamic = 'force-dynamic';

import { useMemo } from 'react';
import { Button } from '@/components/shared/button/Button';
import { useAccountsReceivable } from '@/hooks/useAccountsReceivable';
import Link from '@/shared/ui/AppLink/AppLink';
import { Card, CardContent } from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import AccountsReceivableFilters from '@/features/accountsReceivable/AccountsReceivableFilters';
import AccountsReceivableList from '@/features/accountsReceivable/AccountsReceivableList';
import { InvoiceStatusEnum } from '@/shared';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import {
  ArrowLeft,
  CircleDollarSign,
  CreditCard,
  FileText,
  Plus,
  TrendingUp,
  User,
  Wallet,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';

export default function AccountsReceivablePage() {
  const searchParams = useSearchParams();
  const query = searchParams.get('query') || '';
  const statusFilter = searchParams.get('status') || '';
  const customerIdFilter = searchParams.get('customerId') || '';
  const tab = searchParams.get('tab') || '';
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';

  const { data: allAccounts = [] } = useAccountsReceivable();

  // Apply all filters in memory
  const accountsReceivable = useMemo(() => {
    let filtered = allAccounts;

    // Excluir cuentas absorbidas por unificacion o eliminadas (soft-delete = cancelled)
    filtered = filtered.filter((ar) => !ar.isMerged && ar.status !== 'cancelled');

    // Filtrar por cliente si viene el parametro
    if (customerIdFilter) {
      filtered = filtered.filter((ar) => ar.customerId === customerIdFilter);
    }

    // Filtrar por tab: pendientes (default) o historial (pagadas)
    if (tab === 'history') {
      filtered = filtered.filter((ar) => ar.status === InvoiceStatusEnum.PAID);
    } else if (statusFilter) {
      filtered = filtered.filter((ar) => ar.status === statusFilter);
    } else {
      // Por defecto ocultar las cuentas ya pagadas
      filtered = filtered.filter((ar) => ar.status !== InvoiceStatusEnum.PAID);
    }

    // Apply search query
    if (query) {
      const q = query.toLowerCase();
      filtered = filtered.filter(
        (ar) =>
          (ar.customerName ?? '').toLowerCase().includes(q) ||
          (ar.invoiceNumber ?? '').toLowerCase().includes(q) ||
          (ar.description ?? '').toLowerCase().includes(q),
      );
    }

    // Apply date range filter
    if (dateFrom || dateTo) {
      const fromDate = dateFrom ? new Date(dateFrom + 'T00:00:00') : null;
      const toDate = dateTo ? new Date(dateTo + 'T23:59:59') : null;

      filtered = filtered.filter((ar) => {
        const created = new Date(ar.createdAt);
        if (isNaN(created.getTime())) return true;
        if (fromDate && created < fromDate) return false;
        if (toDate && created > toDate) return false;
        return true;
      });
    }

    return filtered;
  }, [
    allAccounts,
    query,
    statusFilter,
    customerIdFilter,
    tab,
    dateFrom,
    dateTo,
  ]);

  // Totales excluyendo cuentas absorbidas por unificacion (evita doble conteo:
  // la consolidada ya suma los montos de sus originales).
  const accountsForTotals = useMemo(
    () => allAccounts.filter((ar) => !ar.isMerged),
    [allAccounts],
  );
  const totalAmount = accountsForTotals.reduce(
    (sum, ar) => sum + (ar.amount || 0),
    0,
  );
  const totalPending = accountsForTotals.reduce(
    (sum, ar) => sum + ((ar.amount || 0) - (ar.paidAmount || 0)),
    0,
  );
  const totalPaid = accountsForTotals.reduce(
    (sum, ar) => sum + (ar.paidAmount || 0),
    0,
  );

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
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // Nombre del cliente filtrado
  const filteredCustomerName =
    customerIdFilter && accountsReceivable.length > 0
      ? accountsReceivable[0].customerName
      : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 py-4">
        {/* Header Card */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-xl border border-line/50 shadow-sm p-3.5 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand/20 rounded-xl flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5 text-brand" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-content">
                Cuentas por Cobrar
              </h1>
              <p className="text-xs text-dim">
                {filteredCustomerName
                  ? `Cliente: ${filteredCustomerName}`
                  : `${allAccounts.length} cuentas registradas`}
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            {customerIdFilter && (
              <Link href="/private/accounts-receivable">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="w-4 h-4 mr-1.5" />
                  Ver Todas
                </Button>
              </Link>
            )}
            <Link href={PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE_NEW}>
              <Button size="sm">
                <Plus className="w-4 h-4 mr-1.5" />
                Nueva Cuenta
              </Button>
            </Link>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 mb-3">
          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-3.5 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 bg-brand/20 rounded-lg flex items-center justify-center shrink-0">
                <CircleDollarSign className="h-4 w-4 text-brand" />
              </div>
              <span className="text-xs font-medium text-brand">
                Total Facturado
              </span>
            </div>
            <p className="text-lg sm:text-xl font-bold text-content truncate">
              {formatCurrency(totalAmount)}
            </p>
          </div>

          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-3.5 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 bg-ok/20 rounded-lg flex items-center justify-center shrink-0">
                <Wallet className="h-4 w-4 text-ok" />
              </div>
              <span className="text-xs font-medium text-ok">Total Pagado</span>
            </div>
            <p className="text-lg sm:text-xl font-bold text-content truncate">
              {formatCurrency(totalPaid)}
            </p>
          </div>

          <div className="bg-surface/80 backdrop-blur-sm rounded-xl border border-line/50 p-3.5 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 bg-danger/20 rounded-lg flex items-center justify-center shrink-0">
                <TrendingUp className="h-4 w-4 text-danger" />
              </div>
              <span className="text-xs font-medium text-danger">Pendiente</span>
            </div>
            <p className="text-lg sm:text-xl font-bold text-content truncate">
              {formatCurrency(totalPending)}
            </p>
          </div>
        </div>

        {/* Filters */}
        <AccountsReceivableFilters
          query={query}
          statusFilter={statusFilter}
          tab={tab}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />

        {/* Accounts List */}
        <AccountsReceivableList accounts={accountsReceivable} tab={tab} />

        {/* Empty State */}
        {accountsReceivable.length === 0 && (
          <div className="text-center py-16">
            <div className="w-16 h-16 bg-elevated border border-line rounded-full flex items-center justify-center mx-auto mb-4">
              <CreditCard className="h-8 w-8 text-dim" />
            </div>
            <p className="text-dim font-semibold text-lg mb-1">
              Sin cuentas por cobrar
            </p>
            <p className="text-brand text-sm mb-4">
              {customerIdFilter
                ? 'Este cliente no tiene cuentas registradas'
                : 'No se encontraron cuentas con los filtros aplicados'}
            </p>
            <Link href={PRIVATE_ROUTES.ACCOUNTS_RECEIVABLE_NEW}>
              <Button size="sm">
                <Plus className="w-4 h-4 mr-1.5" />
                Crear primera cuenta
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

