'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Clock,
  DollarSign,
  Loader2,
  MapPin,
  Receipt,
  Send,
  Users,
} from 'lucide-react';

interface PublicOrderItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  notes: string | null;
}

interface PublicOrderData {
  id: string;
  orderNumber: string;
  tableName: string | null;
  sector: string | null;
  customerAlias: string | null;
  items: PublicOrderItem[];
  subtotal: number;
  serviceCharge: number;
  tax: number;
  tipAmount: number;
  total: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

interface PublicAccountData {
  id: string;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  paidAmount: number;
  pending: number;
  status: string;
  dueDate: string;
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('es-VE', { style: 'currency', currency: 'USD' }).format(amount);

const formatBs = (amount: number) =>
  `Bs ${new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;

const formatDateTime = (date: string) => {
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

const statusLabel = (paymentStatus: string): { label: string; color: string } => {
  if (paymentStatus === 'paid') return { label: 'Pagada', color: 'bg-green-500' };
  if (paymentStatus === 'pending_verification')
    return { label: 'En verificación', color: 'bg-blue-500' };
  return { label: 'Pendiente de pago', color: 'bg-amber-500' };
};

export default function PrecuentaPublicPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const [order, setOrder] = useState<PublicOrderData | null>(null);
  const [account, setAccount] = useState<PublicAccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bcvRate, setBcvRate] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/public/order/${orderId}`);
        const json = (await res.json()) as {
          success: boolean;
          order?: PublicOrderData;
          account?: PublicAccountData | null;
          error?: string;
        };
        if (!res.ok || !json.success) {
          setError(json.error || 'No se pudo cargar la orden');
          return;
        }
        if (json.order) setOrder(json.order);
        if (json.account) setAccount(json.account);
        if (!json.order && !json.account) {
          setError('No se pudo cargar la orden');
        }
      } catch {
        setError('Error al cargar la orden. Intenta de nuevo.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [orderId]);

  useEffect(() => {
    const loadRate = async () => {
      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || 'https://caolis-api.odincodex.com';
        const res = await fetch(`${apiBase}/api/exchange/bcv-rate`);
        if (!res.ok) return;
        const json = (await res.json()) as { rate?: number };
        if (json.rate && json.rate > 0) setBcvRate(json.rate);
      } catch {
        /* sin tasa: precios solo en USD */
      }
    };
    void loadRate();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-amber-500 animate-spin mx-auto" />
          <p className="text-stone-300 mt-4">Cargando su precuenta...</p>
        </div>
      </div>
    );
  }

  if (error || (!order && !account)) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 flex items-center justify-center p-4">
        <div className="bg-stone-900/80 backdrop-blur-sm border border-red-500/30 rounded-2xl p-8 max-w-md text-center">
          <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-stone-50 mb-2">Orden no encontrada</h1>
          <p className="text-stone-400">{error || 'El enlace puede ser inválido o la orden fue eliminada.'}</p>
        </div>
      </div>
    );
  }

  const status = statusLabel(order?.paymentStatus || 'pending');
  const location = order?.tableName || order?.sector || 'Para llevar';
  const hasPending = (account?.pending ?? 0) > 0.01;

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-950 via-stone-900 to-amber-950 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header - Logo */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-3 mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/arena-logo.jpeg"
              alt="Caolis POS"
              width={64}
              height={64}
              className="rounded-full border-2 border-amber-500 w-16 h-16 object-cover"
            />
            <div className="text-left">
              <h1 className="text-2xl font-bold text-amber-500">Caolis POS</h1>
              <p className="text-xs text-stone-400">Centro Hispano, Maracay</p>
            </div>
          </div>
        </div>

        {/* Card principal */}
        <div className="bg-stone-900/90 backdrop-blur-sm border border-amber-500/20 rounded-2xl shadow-2xl overflow-hidden">
          {/* Header de la orden */}
          <div className="bg-gradient-to-r from-amber-600 to-orange-600 p-5">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs text-amber-100 font-medium uppercase tracking-wider">
                  {account ? 'Factura' : 'Precuenta'}
                </p>
                <h2 className="text-2xl font-bold text-white flex items-center gap-2 mt-1 truncate">
                  <Receipt className="w-6 h-6 flex-shrink-0" />
                  #{account?.invoiceNumber || order?.orderNumber}
                </h2>
              </div>
              <div className={`${status.color} px-3 py-1.5 rounded-full flex-shrink-0`}>
                <span className="text-xs font-bold text-white uppercase">{status.label}</span>
              </div>
            </div>
          </div>

          {/* Info */}
          {order && (
            <div className="p-5 border-b border-stone-800">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-stone-400 text-xs">Ubicación</p>
                    <p className="text-stone-50 font-semibold">{location}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-stone-400 text-xs">Fecha</p>
                    <p className="text-stone-50 font-semibold">{formatDateTime(order.createdAt)}</p>
                  </div>
                </div>
                {(order.customerAlias || account?.customerName) && (
                  <div className="flex items-start gap-2 col-span-2">
                    <Users className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-stone-400 text-xs">Cliente</p>
                      <p className="text-stone-50 font-semibold">
                        {account?.customerName || order.customerAlias}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Items */}
          {order && order.items.length > 0 && (
            <div className="p-5">
              <h3 className="text-xs font-bold text-amber-500 uppercase tracking-wider mb-3">
                Productos ({order.items.length})
              </h3>
              <div className="space-y-2">
                {order.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 py-2 border-b border-stone-800 last:border-0"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-amber-500 font-bold text-sm">{item.quantity}x</span>
                        <span className="text-stone-50 font-medium">{item.name}</span>
                      </div>
                      {item.notes && (
                        <p className="text-xs text-stone-400 italic mt-0.5 ml-6">{item.notes}</p>
                      )}
                      <p className="text-xs text-stone-500 ml-6">
                        {formatCurrency(item.unitPrice)} c/u
                      </p>
                    </div>
                    <span className="text-stone-50 font-bold whitespace-nowrap">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Totales */}
          <div className="bg-stone-950/60 p-5 space-y-2">
            {order && (
              <>
                <div className="flex justify-between text-stone-300 text-sm">
                  <span>Subtotal</span>
                  <span>{formatCurrency(order.subtotal)}</span>
                </div>
                {order.serviceCharge > 0 && (
                  <div className="flex justify-between text-stone-300 text-sm">
                    <span>Servicio (10%)</span>
                    <span>{formatCurrency(order.serviceCharge)}</span>
                  </div>
                )}
                {order.tax > 0 && (
                  <div className="flex justify-between text-stone-300 text-sm">
                    <span>Impuestos</span>
                    <span>{formatCurrency(order.tax)}</span>
                  </div>
                )}
                {order.tipAmount > 0 && (
                  <div className="flex justify-between text-stone-300 text-sm">
                    <span>Propina</span>
                    <span>{formatCurrency(order.tipAmount)}</span>
                  </div>
                )}
                <div className="h-px bg-stone-800 my-2" />
                <div className="flex justify-between items-start">
                  <span className="text-stone-50 font-bold text-lg">Total</span>
                  <div className="text-right">
                    <div className="text-amber-500 font-bold text-2xl">
                      {formatCurrency(order.total)}
                    </div>
                    {bcvRate && (
                      <div className="text-amber-200/80 text-sm font-semibold mt-0.5">
                        {formatBs(order.total * bcvRate)}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Info de cuenta por cobrar */}
            {account && (
              <>
                {order && <div className="h-px bg-stone-800 my-2" />}
                {account.paidAmount > 0 && (
                  <div className="flex justify-between text-emerald-400 text-sm">
                    <span>Ya pagado</span>
                    <span>{formatCurrency(account.paidAmount)}</span>
                  </div>
                )}
                {hasPending && (
                  <div className="flex justify-between items-start pt-2 border-t border-red-500/30">
                    <span className="text-red-300 font-bold text-base">Pendiente</span>
                    <div className="text-right">
                      <div className="text-red-400 font-bold text-2xl">
                        {formatCurrency(account.pending)}
                      </div>
                      {bcvRate && (
                        <div className="text-red-300/80 text-sm font-semibold mt-0.5">
                          {formatBs(account.pending * bcvRate)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Tasa BCV usada */}
            {bcvRate && (
              <div className="pt-2 mt-1 border-t border-stone-800/60">
                <p className="text-[11px] text-stone-500 text-right">
                  Tasa BCV: 1 USD = {formatBs(bcvRate).replace('Bs ', '')} Bs
                </p>
              </div>
            )}
          </div>

          {/* CTA Reportar Pago (solo si hay pendiente) */}
          {account && hasPending && (
            <div className="p-5 border-t border-amber-500/20 bg-gradient-to-br from-amber-900/20 to-orange-900/20">
              <Link href={`/public/reportar-pago/${account.id}`} className="block">
                <button
                  type="button"
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-amber-500/30 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <DollarSign className="w-5 h-5" />
                  Reportar Pago
                  <Send className="w-4 h-4" />
                </button>
              </Link>
              <p className="text-center text-xs text-amber-200/60 mt-2">
                Al reportar, adjunta tu comprobante de pago
              </p>
            </div>
          )}

          {/* Métodos de pago */}
          <div className="p-5 border-t border-stone-800 bg-stone-900/60">
            <h3 className="text-xs font-bold text-amber-500 uppercase tracking-wider mb-3">
              Métodos de pago aceptados
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-stone-800/60 rounded-lg p-2 text-center text-stone-300">
                💵 Efectivo USD
              </div>
              <div className="bg-stone-800/60 rounded-lg p-2 text-center text-stone-300">
                💴 Efectivo Bs
              </div>
              <div className="bg-stone-800/60 rounded-lg p-2 text-center text-stone-300">
                💳 Tarjeta
              </div>
              <div className="bg-stone-800/60 rounded-lg p-2 text-center text-stone-300">
                📱 Pago Móvil BNC
              </div>
            </div>
            <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
              <p className="text-xs text-amber-200 font-semibold mb-1">Pago Móvil BNC</p>
              <p className="text-xs text-stone-300">
                <span className="font-mono">0191</span> · CI:{' '}
                <span className="font-mono">V-15368363</span> · Tlf:{' '}
                <span className="font-mono">0412-8846470</span>
              </p>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 bg-stone-950 text-center">
            <p className="text-xs text-stone-500">
              Este es un resumen de su consumo. Para pagar, presente este número al mesonero o
              cajero:{' '}
              <span className="text-amber-500 font-bold">
                #{account?.invoiceNumber || order?.orderNumber}
              </span>
            </p>
            <p className="text-xs text-stone-600 mt-2">Gracias por su preferencia</p>
          </div>
        </div>
      </div>
    </div>
  );
}
