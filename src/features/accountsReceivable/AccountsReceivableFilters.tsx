'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { Input } from '@/components/shared/input/input';
import SelectCustom from '@/components/shared/selectCustom/SelectCustom';
import { InvoiceStatusEnum } from '@/shared';
import { Calendar, X } from 'lucide-react';

const statusOptions = [
  { value: '', label: 'Todos los estados' },
  { value: InvoiceStatusEnum.PENDING, label: 'Pendiente' },
  { value: InvoiceStatusEnum.PARTIALLY_PAID, label: 'Parcialmente Pagado' },
  { value: InvoiceStatusEnum.PAID, label: 'Pagado' },
  { value: InvoiceStatusEnum.OVERDUE, label: 'Vencido' },
];

interface AccountsReceivableFiltersProps {
  query: string;
  statusFilter: string;
  tab: string;
  dateFrom?: string;
  dateTo?: string;
}

export default function AccountsReceivableFilters({
  query,
  statusFilter,
  tab,
  dateFrom = '',
  dateTo = '',
}: AccountsReceivableFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const pushParams = (params: URLSearchParams) => {
    router.push(`/private/accounts-receivable?${params.toString()}`);
  };

  const handleTabChange = (newTab: string) => {
    const params = new URLSearchParams(searchParams);
    if (newTab === 'history') {
      params.set('tab', 'history');
      params.delete('status');
    } else {
      params.delete('tab');
      params.delete('status');
    }
    params.delete('query');
    pushParams(params);
  };

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (newQuery) {
        params.set('query', newQuery);
      } else {
        params.delete('query');
      }
      pushParams(params);
    }, 400);
  };

  const handleStatusChange = (value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set('status', value);
    } else {
      params.delete('status');
    }
    pushParams(params);
  };

  const handleDateChange = (field: 'dateFrom' | 'dateTo', value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(field, value);
    } else {
      params.delete(field);
    }
    pushParams(params);
  };

  const clearDates = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('dateFrom');
    params.delete('dateTo');
    pushParams(params);
  };

  const isActive = tab !== 'history';
  const hasDateFilter = dateFrom || dateTo;

  return (
    <div className="space-y-4 mb-6">
      {/* Tabs */}
      <div className="flex gap-1 bg-surface/60 backdrop-blur-sm rounded-xl p-1 border border-line/50">
        <button
          onClick={() => handleTabChange('pending')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all ${
            isActive
              ? 'bg-gradient-to-r from-brand to-brand text-white shadow-md'
              : 'text-brand hover:bg-elevated'
          }`}
        >
          Pendientes
        </button>
        <button
          onClick={() => handleTabChange('history')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all ${
            !isActive
              ? 'bg-gradient-to-r from-ok to-ok text-white shadow-md'
              : 'text-brand hover:bg-elevated'
          }`}
        >
          Historial Pagadas
        </button>
      </div>

      {/* Search + Status filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="flex-1">
          <Input
            type="search"
            placeholder="Buscar por cliente, factura o descripcion..."
            defaultValue={query}
            onChange={handleQueryChange}
          />
        </div>
        {isActive && (
          <div className="md:w-48">
            <SelectCustom
              id="status-filter"
              options={statusOptions}
              value={statusFilter}
              placeholder="Filtrar por estado"
              onChange={handleStatusChange}
            />
          </div>
        )}
      </div>

      {/* Date range filter */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
        <div className="flex items-center gap-1.5 text-sm text-dim">
          <Calendar className="w-4 h-4 text-brand" />
          <span className="font-medium">Rango de fecha:</span>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 w-full sm:w-auto mt-2 sm:mt-0">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => handleDateChange('dateFrom', e.target.value)}
            className="w-full sm:w-auto text-sm rounded-lg border border-line py-1.5 px-2.5 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
          />
          <span className="text-dim text-sm text-center hidden sm:block">—</span>
          <input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => handleDateChange('dateTo', e.target.value)}
            className="w-full sm:w-auto text-sm rounded-lg border border-line py-1.5 px-2.5 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
          />
          {hasDateFilter && (
            <button
              type="button"
              onClick={clearDates}
              className="p-1.5 rounded-lg text-dim hover:text-danger hover:bg-danger/10 transition-colors"
              title="Limpiar fechas"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
