'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import { SalesIntervalEnum } from '@/shared';
import { PRIVATE_ROUTES } from '@/shared';
import { Order } from '@/modelTypes/order';
import { convertFirebaseDate } from '@/shared/utils/dateHelpers';
import { getIntervalDateRange } from './intervalUtils';

interface SalesTotalsCardProps {
  interval?: SalesIntervalEnum;
  orders?: Order[];
}

const compareMap: Record<string, SalesIntervalEnum> = {
  [SalesIntervalEnum.TODAY]: SalesIntervalEnum.YESTERDAY,
  [SalesIntervalEnum.CURRENT_WEEK]: SalesIntervalEnum.PREVIOUS_WEEK,
  [SalesIntervalEnum.CURRENT_MONTH]: SalesIntervalEnum.PREVIOUS_MONTH,
};

const compareLabelMap: Record<string, string> = {
  [SalesIntervalEnum.TODAY]: 'vs ayer',
  [SalesIntervalEnum.CURRENT_WEEK]: 'vs semana pasada',
  [SalesIntervalEnum.CURRENT_MONTH]: 'vs mes anterior',
};

const periodLabels: Record<string, string> = {
  [SalesIntervalEnum.TODAY]: 'Hoy',
  [SalesIntervalEnum.YESTERDAY]: 'Ayer',
  [SalesIntervalEnum.CURRENT_WEEK]: 'Esta semana',
  [SalesIntervalEnum.PREVIOUS_WEEK]: 'Semana pasada',
  [SalesIntervalEnum.CURRENT_MONTH]: 'Este mes',
  [SalesIntervalEnum.PREVIOUS_MONTH]: 'Mes anterior',
};

function calcSales(orders: Order[], interval: SalesIntervalEnum) {
  const { start, end } = getIntervalDateRange(interval);
  const filtered = orders.filter((o) => {
    if (o.paymentStatus !== 'paid' || !o.createdAt) return false;
    const date = convertFirebaseDate(o.createdAt);
    return date >= start && date <= end;
  });
  return {
    total: filtered.reduce((s, o) => s + (o.total || 0), 0),
    orders: filtered.length,
    period: periodLabels[interval] || interval,
  };
}

const SalesTotalsCard = ({
  interval = SalesIntervalEnum.TODAY,
  orders = [],
}: SalesTotalsCardProps) => {
  const router = useRouter();

  const salesData = useMemo(() => calcSales(orders, interval), [orders, interval]);

  const compareData = useMemo(() => {
    const compareInterval = compareMap[interval];
    if (!compareInterval) return null;
    return calcSales(orders, compareInterval);
  }, [orders, interval]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('es-VE', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const getChangePercent = (): number | null => {
    if (!compareData) return null;
    if (compareData.total === 0 && salesData.total === 0) return 0;
    if (compareData.total === 0) return 100;
    return ((salesData.total - compareData.total) / compareData.total) * 100;
  };

  const changePercent = getChangePercent();
  const compareLabel = compareLabelMap[interval] ?? null;

  return (
    <Card
      className="hover:scale-105 transition-transform duration-300 cursor-pointer"
      onClick={() => router.push(PRIVATE_ROUTES.ORDERS)}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-brand">
            Ventas Totales
          </CardTitle>
          <TrendingUp className="h-5 w-5 text-emerald-500" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold text-content">
          {formatCurrency(salesData.total)}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Badge variant="success">
            {salesData.orders} órdenes
          </Badge>
        </div>
        {changePercent !== null && compareLabel && (
          <div className="flex items-center gap-1 mt-2">
            {changePercent > 0 ? (
              <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            ) : changePercent < 0 ? (
              <TrendingDown className="h-3.5 w-3.5 text-red-500" />
            ) : (
              <Minus className="h-3.5 w-3.5 text-dim" />
            )}
            <span
              className={`text-xs font-semibold ${
                changePercent > 0
                  ? 'text-emerald-600'
                  : changePercent < 0
                    ? 'text-red-500'
                    : 'text-dim'
              }`}
            >
              {changePercent > 0 ? '+' : ''}
              {changePercent.toFixed(0)}%
            </span>
            <span className="text-xs text-brand">{compareLabel}</span>
          </div>
        )}
        <p className="text-[11px] text-brand mt-1">{salesData.period}</p>
      </CardContent>
    </Card>
  );
};

export default SalesTotalsCard;
