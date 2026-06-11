'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUserStore } from '@/shared/store/useUserStore';
import {
  CheckCircle2,
  X,
  ShieldCheck,
  RefreshCw,
  ImageOff,
  ExternalLink,
  Loader2,
  Search,
  ShieldAlert,
  AlertTriangle,
  Eye,
  Hourglass,
  RotateCw,
  RotateCcw,
} from 'lucide-react';
import { Order, PendingPaymentEntry, PendingPaymentOcr } from '@/modelTypes/order';
import {
  usePendingVerificationOrders,
  useUpdateOrder,
  usePOSData,
} from '@/hooks/useOrders';
import { useCreatePayment } from '@/hooks/usePayments';
import { useCreateInvoice } from '@/hooks/useInvoices';
import { useCreateTip } from '@/hooks/useTips';
import { useUpdateTable } from '@/hooks/useTables';
import { PRIVATE_ROUTES } from '@/shared';
import { PaymentStatusEnum } from '@/shared/types/enumShared';
import { useToast } from '@/components/hooks/useToast';
import { approveOrderPayment } from '@/features/pos/services/approveOrderPayment';
import { useBcvRate } from '@/hooks/useBcvRate';

function getMethodLabel(m?: string | null): string {
  switch (m) {
    case 'CASH_USD': return 'Efectivo USD';
    case 'CASH_BS': return 'Efectivo Bs';
    case 'PAGO_MOVIL': return 'Pago Movil';
    case 'TRANSFER': return 'Transferencia';
    case 'CARD': return 'Tarjeta';
    default: return m ?? '—';
  }
}

function shortOrderId(o: Order): string {
  return o.orderNumber ?? o.id.slice(-8).toUpperCase();
}

/**
 * Badge visual del resultado del OCR sobre las fotos del cobro pendiente.
 * - 🟢 ok: refs y montos coinciden
 * - 🟡 mismatch: refs ingresadas no coinciden con la foto
 * - 🔴 fraud_suspect: la ref de la foto YA esta en otra orden (voucher reusado)
 * - ⏳ procesando: tiene fotos pero el OCR aun no corrio
 */
function OcrBadge({
  payment,
  onShowDetail,
}: {
  payment: PendingPaymentEntry;
  onShowDetail: (ocr: PendingPaymentOcr) => void;
}) {
  const ocr = payment.ocr;
  const hasProofs = (payment.proofUrls?.length ?? 0) > 0;
  if (!hasProofs) return null;

  if (!ocr) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mt-1 text-[10px] bg-elevated text-dim rounded">
        <Hourglass className="w-3 h-3 animate-pulse" />
        OCR procesando…
      </span>
    );
  }

  const styles: Record<string, string> = {
    ok: 'bg-ok/15 text-ok border border-ok/30',
    mismatch: 'bg-warning/15 text-warning border border-warning/30',
    fraud_suspect: 'bg-danger/20 text-danger border border-danger/40 font-bold',
    failed: 'bg-elevated text-dim border border-line',
  };
  const labels: Record<string, string> = {
    ok: 'OCR ✓ Refs OK',
    mismatch: 'OCR ⚠ Refs no coinciden',
    fraud_suspect: '🚨 VOUCHER REUSADO',
    failed: 'OCR no leyó',
  };
  const Icon =
    ocr.status === 'fraud_suspect'
      ? ShieldAlert
      : ocr.status === 'mismatch'
        ? AlertTriangle
        : ocr.status === 'ok'
          ? CheckCircle2
          : Eye;

  return (
    <button
      type="button"
      onClick={() => onShowDetail(ocr)}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 mt-1 text-[10px] rounded cursor-pointer hover:opacity-80 transition ${
        styles[ocr.status] ?? styles.failed
      }`}
      title="Click para ver detalle del OCR"
    >
      <Icon className="w-3 h-3" />
      {labels[ocr.status] ?? ocr.status}
    </button>
  );
}

/**
 * True si la orden tiene al menos un cobro pendiente con voucher reusado
 * detectado por OCR. Pinta toda la fila en rojo para que el cajero no lo
 * apruebe sin revisar.
 */
function hasFraudSuspect(order: Order): boolean {
  return (order.pendingPayments ?? []).some(
    (p) => p.ocr?.status === 'fraud_suspect',
  );
}

function hasOcrMismatch(order: Order): boolean {
  return (order.pendingPayments ?? []).some(
    (p) => p.ocr?.status === 'mismatch',
  );
}

export default function VerifyPaymentsPage() {
  const router = useRouter();
  const { user } = useUserStore();
  const { data: pendingOrders = [], isLoading, refetch } =
    usePendingVerificationOrders();
  const { data: posData } = usePOSData();
  const { data: bcvData } = useBcvRate();
  const bcvRate = bcvData?.rate ?? 0;
  const toast = useToast();

  const createPayment = useCreatePayment();
  const createInvoice = useCreateInvoice();
  const createTip = useCreateTip();
  const updateOrder = useUpdateOrder();
  const updateTable = useUpdateTable();

  // Para el lookup del nombre uso TODOS los usuarios (no solo waiters activos),
  // asi tambien resuelve nombres de mesoneros desactivados que cobraron antes.
  const allUsers = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return ((posData as any)?.users ?? []) as Array<{ id: string; name: string; role?: string; isActive?: boolean }>;
  }, [posData]);

  // Para el filtro mostramos solo los waiters que tienen ordenes pendientes,
  // pero el name lookup va contra allUsers para tolerar inactivos.
  const waiters = allUsers;

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterWaiter, setFilterWaiter] = useState<string>('all');
  const [filterMethod, setFilterMethod] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [imageModalUrl, setImageModalUrl] = useState<string | null>(null);
  const [imageRotation, setImageRotation] = useState(0);

  const openImageModal = (url: string) => {
    setImageModalUrl(url);
    setImageRotation(0);
  };
  const [ocrDetailOpen, setOcrDetailOpen] = useState<PendingPaymentOcr | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [approveProgress, setApproveProgress] = useState<{
    current: number;
    total: number;
    errors: number;
  } | null>(null);

  // Rechazo masivo
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Opciones derivadas
  const waiterOptions = useMemo(() => {
    const map = new Map<string, string>();
    pendingOrders.forEach((o) => {
      if (o.waiterId) {
        const name =
          waiters.find((w) => w.id === o.waiterId)?.name ??
          'Sin nombre';
        map.set(o.waiterId, name);
      }
    });
    return Array.from(map.entries()).sort((a, b) =>
      a[1].localeCompare(b[1]),
    );
  }, [pendingOrders, waiters]);

  const methodOptions = useMemo(() => {
    const set = new Set<string>();
    pendingOrders.forEach((o) => {
      if (o.pendingPayments && o.pendingPayments.length > 0) {
        o.pendingPayments.forEach((p) => p.method && set.add(p.method));
      } else if (o.paymentMethod) {
        set.add(o.paymentMethod);
      }
    });
    return Array.from(set).sort();
  }, [pendingOrders]);

  const filteredOrders = useMemo(() => {
    return pendingOrders.filter((o) => {
      if (filterWaiter !== 'all' && o.waiterId !== filterWaiter) return false;
      if (filterMethod !== 'all') {
        const methods =
          o.pendingPayments && o.pendingPayments.length > 0
            ? o.pendingPayments.map((p) => p.method)
            : [o.paymentMethod];
        if (!methods.includes(filterMethod as never)) return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const wname = waiters
          .find((w) => w.id === o.waiterId)?.name?.toLowerCase() ?? '';
        const tname = (o.tableName ?? '').toLowerCase();
        const num = shortOrderId(o).toLowerCase();
        if (!wname.includes(q) && !tname.includes(q) && !num.includes(q))
          return false;
      }
      return true;
    });
  }, [pendingOrders, filterWaiter, filterMethod, searchTerm, waiters]);

  const allFilteredSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((o) => selectedIds.has(o.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredOrders.forEach((o) => next.delete(o.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredOrders.forEach((o) => next.add(o.id));
        return next;
      });
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearFilters = () => {
    setFilterWaiter('all');
    setFilterMethod('all');
    setSearchTerm('');
  };

  const hasActiveFilter =
    filterWaiter !== 'all' || filterMethod !== 'all' || !!searchTerm.trim();

  const selectedOrders = pendingOrders.filter((o) => selectedIds.has(o.id));

  const handleBulkApprove = async () => {
    if (selectedOrders.length === 0) return;

    setIsApproving(true);
    setApproveProgress({ current: 0, total: selectedOrders.length, errors: 0 });
    let errors = 0;
    let processed = 0;

    for (const order of selectedOrders) {
      processed += 1;
      try {
        const waiterName = waiters.find((w) => w.id === order.waiterId)?.name;
        await approveOrderPayment({
          order,
          cashierUserId: user?.id ?? 'unknown-user',
          waiterName,
          bcvRate,
          mutations: {
            createPayment,
            createTip,
            updateOrder,
            updateTable,
            createInvoice,
          },
        });
      } catch (err) {
        console.error('[VerifyPayments] error aprobando', order.id, err);
        errors += 1;
      }
      setApproveProgress({
        current: processed,
        total: selectedOrders.length,
        errors,
      });
    }

    setIsApproving(false);
    setApproveProgress(null);
    setSelectedIds(new Set());
    void refetch();

    if (errors === 0) {
      toast.success({
        title: 'Pagos aprobados',
        description: `${processed} ordenes verificadas y cobradas.`,
      });
    } else {
      toast.error({
        title: 'Algunas ordenes fallaron',
        description: `${processed - errors} OK, ${errors} con error. Las que fallaron quedan disponibles para reintentar.`,
      });
    }
  };

  const handleBulkReject = async () => {
    if (selectedOrders.length === 0) return;
    if (!rejectReason.trim()) {
      toast.error({
        title: 'Motivo requerido',
        description: 'Indica una razon del rechazo.',
      });
      return;
    }
    setIsRejecting(true);
    let errors = 0;
    for (const order of selectedOrders) {
      try {
        await updateOrder.mutateAsync({
          id: order.id,
          data: {
            paymentRejected: true,
            paymentRejectionReason: rejectReason.trim(),
            paymentRejectedAt: new Date(),
            paymentRejectedBy: user?.id ?? 'unknown-user',
            paymentStatus: PaymentStatusEnum.PENDING,
            pendingPayments: null,
            paymentProofUrls: null,
            paymentReference: null,
            paymentAmountBs: null,
            updatedAt: new Date(),
          },
        });
      } catch (err) {
        console.error('[VerifyPayments] error rechazando', order.id, err);
        errors += 1;
      }
    }
    setIsRejecting(false);
    setShowRejectModal(false);
    setRejectReason('');
    setSelectedIds(new Set());
    void refetch();
    if (errors === 0) {
      toast.success({
        title: 'Pagos rechazados',
        description: `${selectedOrders.length} ordenes devueltas al mesonero.`,
      });
    } else {
      toast.error({
        title: 'Algunas fallaron',
        description: `${selectedOrders.length - errors} OK, ${errors} con error.`,
      });
    }
  };

  const goToDetail = (orderId: string) => {
    router.push(PRIVATE_ROUTES.POS_PAYMENT(orderId));
  };

  return (
    <div className="p-4 md:p-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-accent" />
          <h1 className="text-xl md:text-2xl font-bold text-content">
            Verificar Pagos
          </h1>
          <span className="px-2 py-0.5 bg-accent/10 text-accent text-xs font-semibold rounded-full">
            {hasActiveFilter
              ? `${filteredOrders.length} / ${pendingOrders.length}`
              : pendingOrders.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="flex items-center gap-1 px-3 py-1.5 text-sm bg-surface border border-line rounded-lg hover:bg-elevated text-dim hover:text-content"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refrescar
        </button>
      </div>

      <p className="text-sm text-dim mb-4">
        Pensado para eventos. Aprueba multiples pagos en bloque (genera
        facturas, comisiones, libera mesas e imprime ticket termico).
      </p>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2 mb-4 p-3 bg-surface border border-line rounded-lg">
        <div className="flex items-center gap-1 flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-dim" />
          <input
            type="text"
            placeholder="Buscar mesa, mesonero u orden..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 px-2 py-1.5 text-sm bg-transparent text-content placeholder:text-dim focus:outline-none"
          />
        </div>
        <select
          value={filterWaiter}
          onChange={(e) => setFilterWaiter(e.target.value)}
          className="px-3 py-1.5 text-sm bg-elevated border border-line rounded-lg text-content focus:border-accent focus:outline-none"
        >
          <option value="all">Todos los mesoneros</option>
          {waiterOptions.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <select
          value={filterMethod}
          onChange={(e) => setFilterMethod(e.target.value)}
          className="px-3 py-1.5 text-sm bg-elevated border border-line rounded-lg text-content focus:border-accent focus:outline-none"
        >
          <option value="all">Todos los pagos</option>
          {methodOptions.map((m) => (
            <option key={m} value={m}>{getMethodLabel(m)}</option>
          ))}
        </select>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={clearFilters}
            className="px-3 py-1.5 text-xs text-dim hover:text-content underline"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Acciones masivas */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-4 p-3 bg-accent/5 border border-accent/30 rounded-lg">
          <span className="font-semibold text-content">
            {selectedIds.size} seleccionada(s)
          </span>
          <span className="text-dim text-sm">·</span>
          <span className="text-sm text-dim">
            Total: ${selectedOrders.reduce((s, o) => s + o.total + (o.tipAmount ?? 0), 0).toFixed(2)}
          </span>
          <div className="flex-1" />
          <button
            type="button"
            disabled={isApproving || isRejecting}
            onClick={() => setShowRejectModal(true)}
            className="px-3 py-1.5 bg-surface border border-danger/30 text-danger hover:bg-danger/10 text-sm font-bold rounded-lg disabled:opacity-50 flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            Rechazar
          </button>
          <button
            type="button"
            disabled={isApproving || isRejecting}
            onClick={() => { if (selectedOrders.length > 0) setShowApproveModal(true); }}
            className="px-4 py-1.5 bg-ok text-white hover:bg-ok/90 text-sm font-bold rounded-lg disabled:opacity-50 flex items-center gap-1"
          >
            {isApproving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {approveProgress
                  ? `Aprobando ${approveProgress.current}/${approveProgress.total}...`
                  : 'Aprobando...'}
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Aprobar {selectedIds.size} seleccionada(s)
              </>
            )}
          </button>
        </div>
      )}

      {/* Tabla */}
      {isLoading ? (
        <div className="p-8 text-center text-dim">Cargando...</div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-12 text-center text-dim bg-surface/40 border border-line rounded-lg">
          {pendingOrders.length === 0
            ? 'No hay pagos por verificar.'
            : 'Ningun pago coincide con los filtros.'}
        </div>
      ) : (
        <div className="bg-surface border border-line rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-elevated border-b border-line text-dim text-xs uppercase tracking-wide">
                <tr>
                  <th className="p-3 text-left w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 cursor-pointer accent-accent"
                    />
                  </th>
                  <th className="p-3 text-left">Orden / Mesa</th>
                  <th className="p-3 text-left">Mesonero</th>
                  <th className="p-3 text-left">Pagos</th>
                  <th className="p-3 text-left">Comprobantes</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => {
                  const waiter = waiters.find((w) => w.id === order.waiterId);
                  const payments =
                    order.pendingPayments && order.pendingPayments.length > 0
                      ? order.pendingPayments
                      : order.paymentMethod
                        ? [{
                            method: order.paymentMethod,
                            amount: order.total,
                            amountBs: (order.paymentAmountBs ?? 0) || 0,
                            reference: order.paymentReference,
                            pagoMovilPhone: order.pagoMovilPhone,
                            pagoMovilCedula: order.pagoMovilCedula,
                            pagoMovilBanco: order.pagoMovilBanco,
                            proofUrls: order.paymentProofUrls,
                          }]
                        : [];
                  const allProofs = Array.from(new Set([
                    ...(order.paymentProofUrls ?? []),
                    ...(order.pendingPayments?.flatMap((p) => p.proofUrls ?? []) ?? []),
                  ].filter(Boolean))) as string[];
                  const isSelected = selectedIds.has(order.id);

                  const fraud = hasFraudSuspect(order);
                  const mismatch = !fraud && hasOcrMismatch(order);

                  return (
                    <tr
                      key={order.id}
                      className={`border-b border-line transition-colors ${
                        fraud
                          ? 'bg-danger/10 border-danger/30 hover:bg-danger/15'
                          : mismatch
                            ? 'bg-warning/5 hover:bg-warning/10'
                            : isSelected
                              ? 'bg-accent/5'
                              : 'hover:bg-elevated/40'
                      }`}
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOne(order.id)}
                          className="w-4 h-4 cursor-pointer accent-accent"
                        />
                      </td>
                      <td className="p-3 align-top">
                        <div className="font-mono font-bold text-content">
                          {shortOrderId(order)}
                        </div>
                        {order.tableName && (
                          <div className="text-xs text-dim">{order.tableName}</div>
                        )}
                        {order.customerAlias && (
                          <div className="text-xs text-dim italic">
                            {order.customerAlias}
                          </div>
                        )}
                        {order.sector && (
                          <div className="text-[10px] text-dim mt-0.5 capitalize">
                            {order.sector.replace(/_/g, ' ')}
                          </div>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <div className="text-content">{waiter?.name ?? '—'}</div>
                      </td>
                      <td className="p-3 align-top">
                        <div className="space-y-1">
                          {payments.map((p, i) => (
                            <div key={i} className="text-xs">
                              <span className="inline-flex px-2 py-0.5 bg-elevated text-content rounded font-medium">
                                {getMethodLabel(p.method)}
                              </span>
                              {p.amountBs ? (
                                <span className="ml-1.5 text-dim">
                                  Bs. {p.amountBs.toFixed(2)}
                                </span>
                              ) : null}
                              {p.reference && (
                                <div className="text-[10px] text-dim mt-0.5">
                                  Ref: {p.reference}
                                </div>
                              )}
                              {p.pagoMovilPhone && (
                                <div className="text-[10px] text-dim">
                                  Tel: {p.pagoMovilPhone} · CI: {p.pagoMovilCedula}
                                  {p.pagoMovilBanco && ` · ${p.pagoMovilBanco}`}
                                </div>
                              )}
                              <OcrBadge
                                payment={p as PendingPaymentEntry}
                                onShowDetail={setOcrDetailOpen}
                              />
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 align-top">
                        {allProofs.length === 0 ? (
                          <ImageOff className="w-5 h-5 text-dim" />
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {allProofs.slice(0, 3).map((url, i) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={i}
                                src={url}
                                alt={`Comprobante ${i + 1}`}
                                onClick={() => openImageModal(url)}
                                className="w-12 h-12 object-cover rounded border border-line cursor-pointer hover:border-accent transition"
                              />
                            ))}
                            {allProofs.length > 3 && (
                              <span className="px-1.5 py-0.5 text-[10px] text-dim">
                                +{allProofs.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3 align-top text-right">
                        <div className="font-bold text-accent">
                          ${order.total.toFixed(2)}
                        </div>
                        {(order.tipAmount ?? 0) > 0 && (
                          <div className="text-[10px] text-ok">
                            +${(order.tipAmount ?? 0).toFixed(2)} prop
                          </div>
                        )}
                        {order.bcvRate && (
                          <div className="text-[10px] text-dim">
                            {order.bcvRate.toFixed(2)} Bs/$
                          </div>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <button
                          type="button"
                          onClick={() => goToDetail(order.id)}
                          className="px-2 py-1 text-xs text-dim hover:text-content border border-line rounded inline-flex items-center gap-1"
                          title="Abrir detalle (flujo manual con override)"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Detalle
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de imagen */}
      {imageModalUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80"
          onClick={() => setImageModalUrl(null)}
        >
          <div
            className="bg-surface rounded-lg shadow-2xl max-w-3xl w-full flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-3 border-b border-line">
              <span className="text-sm text-dim">Comprobante</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImageRotation((r) => (r - 90 + 360) % 360)}
                  className="p-1.5 hover:bg-elevated rounded text-dim hover:text-content"
                  title="Rotar izquierda"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setImageRotation((r) => (r + 90) % 360)}
                  className="p-1.5 hover:bg-elevated rounded text-dim hover:text-content"
                  title="Rotar derecha"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setImageModalUrl(null)}
                  className="p-1 hover:bg-elevated rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-black/40 p-4" style={{ minHeight: '60vh' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageModalUrl}
                alt="Comprobante full"
                className="max-h-[70vh] max-w-full object-contain transition-transform duration-200"
                style={{ transform: `rotate(${imageRotation}deg)` }}
              />
            </div>
            <div className="p-2 flex items-center justify-center gap-4 border-t border-line">
              <span className="text-xs text-dim">{imageRotation}°</span>
              <a
                href={imageModalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-accent hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                Abrir en nueva pestaña
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal de detalle OCR */}
      {ocrDetailOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => setOcrDetailOpen(null)}
        >
          <div
            className="bg-surface rounded-lg shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-3 border-b border-line">
              <div className="flex items-center gap-2">
                {ocrDetailOpen.status === 'fraud_suspect' ? (
                  <ShieldAlert className="w-5 h-5 text-danger" />
                ) : ocrDetailOpen.status === 'mismatch' ? (
                  <AlertTriangle className="w-5 h-5 text-warning" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-ok" />
                )}
                <span className="font-bold text-content">
                  Análisis OCR del comprobante
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOcrDetailOpen(null)}
                className="p-1 hover:bg-elevated rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-auto space-y-3 text-sm">
              {/* Status */}
              <div
                className={`p-3 rounded border ${
                  ocrDetailOpen.status === 'fraud_suspect'
                    ? 'bg-danger/10 border-danger/30 text-danger'
                    : ocrDetailOpen.status === 'mismatch'
                      ? 'bg-warning/10 border-warning/30 text-warning'
                      : 'bg-ok/10 border-ok/30 text-ok'
                }`}
              >
                <div className="font-bold text-base">
                  {ocrDetailOpen.status === 'fraud_suspect'
                    ? '🚨 Posible voucher reusado'
                    : ocrDetailOpen.status === 'mismatch'
                      ? '⚠️ Las refs ingresadas no coinciden con la foto'
                      : '✅ Datos coinciden — comprobante OK'}
                </div>
                {ocrDetailOpen.warnings.length > 0 && (
                  <ul className="mt-2 list-disc list-inside text-xs space-y-1">
                    {ocrDetailOpen.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Conflictos detectados */}
              {ocrDetailOpen.duplicateInOtherOrders.length > 0 && (
                <div className="bg-danger/5 border border-danger/20 rounded p-3">
                  <div className="font-bold text-danger mb-2">
                    Refs detectadas en otras órdenes:
                  </div>
                  <ul className="space-y-1 text-xs">
                    {ocrDetailOpen.duplicateInOtherOrders.map((d, i) => (
                      <li key={i} className="text-content">
                        Ref{' '}
                        <span className="font-mono font-bold">{d.part}</span> →
                        orden{' '}
                        <span className="font-mono">
                          #{String(d.orderId).slice(-8).toUpperCase()}
                        </span>{' '}
                        ({d.source}
                        {d.amount ? `, $${Number(d.amount).toFixed(2)}` : ''})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Datos extraídos */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Refs ingresadas (mesonero)</div>
                  <div className="font-mono">
                    {ocrDetailOpen.inputRefs.join(', ') || '—'}
                  </div>
                </div>
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Refs detectadas en foto</div>
                  <div className="font-mono">
                    {ocrDetailOpen.extractedShortRefs.join(', ') || '—'}
                  </div>
                </div>
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Refs largas (banco)</div>
                  <div className="font-mono break-all">
                    {ocrDetailOpen.extractedRefs.join(', ') || '—'}
                  </div>
                </div>
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Montos en Bs</div>
                  <div className="font-mono">
                    {ocrDetailOpen.extractedAmountsBs
                      .map((a) => a.toLocaleString('es-VE'))
                      .join(', ') || '—'}
                  </div>
                </div>
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Códigos aprobación</div>
                  <div className="font-mono">
                    {ocrDetailOpen.extractedCodes.join(', ') || '—'}
                  </div>
                </div>
                <div className="bg-elevated/40 rounded p-2">
                  <div className="text-dim mb-1">Imágenes procesadas</div>
                  <div className="font-mono">
                    {ocrDetailOpen.imagesProcessed}
                  </div>
                </div>
              </div>

              {/* Detalle por imagen */}
              {ocrDetailOpen.perImage.length > 0 && (
                <div>
                  <div className="font-bold text-content mb-2 text-xs">
                    Detalle por imagen:
                  </div>
                  <div className="space-y-2">
                    {ocrDetailOpen.perImage.map((p, i) => (
                      <div
                        key={i}
                        className="flex gap-2 bg-elevated/40 rounded p-2 text-[11px]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.url}
                          alt={`img${i + 1}`}
                          className="w-16 h-16 object-cover rounded border border-line cursor-pointer"
                          onClick={() => setImageModalUrl(p.url)}
                        />
                        <div className="flex-1 space-y-0.5">
                          <div>
                            <span className="text-dim">Refs:</span>{' '}
                            <span className="font-mono">
                              {p.refs.join(', ') || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-dim">Bs:</span>{' '}
                            <span className="font-mono">
                              {p.amountsBs
                                .map((a) => a.toLocaleString('es-VE'))
                                .join(', ') || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-dim">Aprob:</span>{' '}
                            <span className="font-mono">
                              {p.codes.join(', ') || '—'}
                            </span>{' '}
                            <span className="text-dim">·</span>{' '}
                            <span>{p.type ?? '—'}</span>{' '}
                            <span className="text-dim">·</span>{' '}
                            <span>{p.status ?? '—'}</span>
                          </div>
                          {p.durationMs ? (
                            <div className="text-dim">
                              OCR: {p.durationMs}ms
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-[10px] text-dim text-right">
                Procesado:{' '}
                {new Date(ocrDetailOpen.processedAt).toLocaleString('es-VE', {
                  timeZone: 'America/Caracas',
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmacion de aprobacion masiva */}
      {showApproveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-surface rounded-xl border border-ok/30 shadow-2xl p-6 max-w-sm w-full">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-ok/20 rounded-xl flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-ok" />
              </div>
              <div>
                <h3 className="font-bold text-content">Confirmar aprobación</h3>
                <p className="text-xs text-dim">Esta acción no se puede deshacer</p>
              </div>
            </div>
            <div className="bg-elevated rounded-xl p-3 mb-5 text-sm space-y-1">
              <p className="text-content">
                Se aprobarán <span className="font-bold text-ok">{selectedOrders.length}</span> pago{selectedOrders.length !== 1 ? 's' : ''}.
              </p>
              <p className="text-dim text-xs">Esto creará las facturas, registrará las propinas para comisiones y liberará las mesas correspondientes.</p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                className="flex-1 px-4 py-2 rounded-lg border border-line text-dim hover:text-content text-sm"
                onClick={() => setShowApproveModal(false)}
                disabled={isApproving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="flex-1 px-4 py-2 rounded-lg bg-ok text-white hover:bg-ok/90 text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
                onClick={() => { setShowApproveModal(false); void handleBulkApprove(); }}
                disabled={isApproving}
              >
                {isApproving ? <><Loader2 className="w-4 h-4 animate-spin" />Aprobando...</> : <><ShieldCheck className="w-4 h-4" />Aprobar</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de rechazo masivo */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-surface rounded-lg shadow-2xl w-full max-w-md p-4">
            <h3 className="font-bold text-content mb-3">
              Rechazar {selectedIds.size} pago(s)
            </h3>
            <p className="text-sm text-dim mb-3">
              Las ordenes vuelven al mesonero para que corrija el cobro. El
              motivo se aplicara a todas las seleccionadas.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Motivo del rechazo..."
              rows={3}
              className="w-full p-2 text-sm bg-elevated border border-line rounded resize-none focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end gap-2 mt-3">
              <button
                type="button"
                disabled={isRejecting}
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason('');
                }}
                className="px-3 py-1.5 text-sm text-dim hover:text-content"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isRejecting || !rejectReason.trim()}
                onClick={handleBulkReject}
                className="px-3 py-1.5 bg-danger text-white text-sm font-bold rounded disabled:opacity-50 inline-flex items-center gap-1"
              >
                {isRejecting && <Loader2 className="w-4 h-4 animate-spin" />}
                Rechazar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
