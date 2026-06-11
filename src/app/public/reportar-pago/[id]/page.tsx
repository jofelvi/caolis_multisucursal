'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
import { getFirebaseStorage } from '@/services/firebase/firebase';
import { PaymentMethodEnum } from '@/shared/types/enumShared';
import { VENEZUELAN_BANKS } from '@/shared/constants/banks';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  DollarSign,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Send,
  Upload,
  User,
} from 'lucide-react';

interface PublicAccountData {
  id: string;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  paidAmount: number;
  pending: number;
  dueDate: string;
  status: string;
}

const paymentMethodLabels: Record<PaymentMethodEnum, string> = {
  [PaymentMethodEnum.CASH_USD]: 'Efectivo USD',
  [PaymentMethodEnum.CASH_BS]: 'Efectivo Bs',
  [PaymentMethodEnum.TRANSFER]: 'Transferencia',
  [PaymentMethodEnum.PAGO_MOVIL]: 'Pago Movil',
  [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: 'Pago Movil Manual',
  [PaymentMethodEnum.CARD]: 'Tarjeta',
};

// Datos del Pago Movil del restaurante (BNC)
const PAGO_MOVIL_DESTINO = {
  banco: 'BNC - Banco Nacional de Crédito',
  telefono: '0412-8846470',
  cedula: 'V-15368363',
};

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('es-VE', { style: 'currency', currency: 'USD' }).format(
    amount,
  );

const formatBs = (amount: number) =>
  `Bs. ${new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)}`;

const formatDate = (date: string | Date) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date);
  return d.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export default function ReportPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [account, setAccount] = useState<PublicAccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tasa BCV
  const [bcvRate, setBcvRate] = useState<number>(0);
  const [loadingBcv, setLoadingBcv] = useState(false);

  // Form state
  const [method, setMethod] = useState<PaymentMethodEnum>(PaymentMethodEnum.PAGO_MOVIL);
  const [amountUsd, setAmountUsd] = useState('');
  const [amountBs, setAmountBs] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'BS'>('BS');
  const [reference, setReference] = useState('');
  const [phone, setPhone] = useState('');
  const [cedula, setCedula] = useState('');
  const [banco, setBanco] = useState('');
  const [destinationAccount, setDestinationAccount] = useState(
    PAGO_MOVIL_DESTINO.telefono,
  );
  const [paidAt, setPaidAt] = useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // ── Cargar tasa BCV ──
  const loadBcvRate = useCallback(async () => {
    setLoadingBcv(true);
    try {
      const res = await fetch('/api/bcv-rate');
      const data = await res.json();
      if (data.success && data.rate) {
        setBcvRate(data.rate);
      }
    } catch {
      // Silencioso
    } finally {
      setLoadingBcv(false);
    }
  }, []);

  // ── Cargar la cuenta ──
  const loadAccount = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/public/accounts-receivable/${id}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoadError(data.error || 'No se pudo cargar la cuenta');
        return;
      }
      setAccount(data.account);
      if (data.account.customerName) {
        setReporterName(data.account.customerName);
      }
    } catch {
      setLoadError('Error de conexion al cargar la cuenta');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAccount();
    void loadBcvRate();
  }, [loadAccount, loadBcvRate]);

  // Prellenar monto con el pendiente cuando se carga la cuenta
  useEffect(() => {
    if (account && bcvRate > 0 && !amountUsd && !amountBs) {
      setAmountUsd(account.pending.toFixed(2));
      setAmountBs((account.pending * bcvRate).toFixed(2));
    }
  }, [account, bcvRate, amountUsd, amountBs]);

  // ── Sincronizar montos USD <-> Bs ──
  const handleAmountUsdChange = (value: string) => {
    setAmountUsd(value);
    const num = parseFloat(value);
    if (!isNaN(num) && bcvRate > 0) {
      setAmountBs((num * bcvRate).toFixed(2));
    } else {
      setAmountBs('');
    }
  };

  const handleAmountBsChange = (value: string) => {
    setAmountBs(value);
    const num = parseFloat(value);
    if (!isNaN(num) && bcvRate > 0) {
      setAmountUsd((num / bcvRate).toFixed(2));
    } else {
      setAmountUsd('');
    }
  };

  // ── Pagar pendiente completo ──
  const handlePayFull = () => {
    if (!account || bcvRate <= 0) return;
    setAmountUsd(account.pending.toFixed(2));
    setAmountBs((account.pending * bcvRate).toFixed(2));
  };

  // ── Copiar al portapapeles ──
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Solo se aceptan imagenes');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen no puede pesar mas de 5MB');
      return;
    }
    setError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!imageFile) {
      setError('Debe adjuntar la imagen del comprobante');
      return;
    }

    const parsedAmountUsd = parseFloat(amountUsd);
    if (!parsedAmountUsd || parsedAmountUsd <= 0) {
      setError('Ingrese un monto valido');
      return;
    }

    // Validar que no exceda el pendiente
    if (account && parsedAmountUsd > account.pending + 0.01) {
      setError(
        `El monto ($${parsedAmountUsd.toFixed(2)}) supera el pendiente ($${account.pending.toFixed(2)})`,
      );
      return;
    }

    const isPagoMovil = method === PaymentMethodEnum.PAGO_MOVIL;
    const isTransfer = method === PaymentMethodEnum.TRANSFER;

    if ((isPagoMovil || isTransfer) && !reference.trim()) {
      setError('La referencia es obligatoria para pago movil y transferencias');
      return;
    }

    if (isPagoMovil && !phone.trim()) {
      setError('El telefono del pago movil es obligatorio');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Subir imagen a Firebase Storage
      const storageRef = ref(
        getFirebaseStorage(),
        `payment-proofs/${id}/${uuidv4()}_${imageFile.name}`,
      );
      const snapshot = await uploadBytes(storageRef, imageFile);
      const proofImageUrl = await getDownloadURL(snapshot.ref);

      // 2. Crear el reporte via API
      const parsedAmountBs = parseFloat(amountBs);
      const res = await fetch('/api/public/payment-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountReceivableId: id,
          amount: parsedAmountUsd,
          amountBs: !isNaN(parsedAmountBs) ? parsedAmountBs : undefined,
          method,
          reference: reference || undefined,
          phone: phone || undefined,
          cedula: cedula || undefined,
          banco: banco || undefined,
          destinationAccount: isPagoMovil ? destinationAccount : undefined,
          paidAt,
          notes: notes || undefined,
          proofImageUrl,
          reporterName: reporterName || undefined,
          reporterPhone: reporterPhone || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Error al enviar el reporte');
        return;
      }
      setSubmitted(true);
    } catch (err) {
      setError(
        'Error al enviar el reporte: ' +
          (err instanceof Error ? err.message : 'desconocido'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const needsReference =
    method === PaymentMethodEnum.PAGO_MOVIL ||
    method === PaymentMethodEnum.TRANSFER ||
    method === PaymentMethodEnum.CARD;
  const isPagoMovil = method === PaymentMethodEnum.PAGO_MOVIL;
  const usesBs =
    method === PaymentMethodEnum.PAGO_MOVIL ||
    method === PaymentMethodEnum.CASH_BS ||
    method === PaymentMethodEnum.TRANSFER;

  // ──────────── Loading ────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
          <p className="text-amber-800">Cargando informacion...</p>
        </div>
      </div>
    );
  }

  // ──────────── Error cargando cuenta ────────────
  if (loadError || !account) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 via-rose-50 to-pink-50 flex items-center justify-center p-4">
        <div className="bg-surface rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-xl font-bold text-content mb-2">
            Cuenta no encontrada
          </h1>
          <p className="text-dim text-sm">
            {loadError ||
              'No pudimos cargar la cuenta por cobrar. Verifica el enlace e intenta nuevamente.'}
          </p>
        </div>
      </div>
    );
  }

  // ──────────── Cuenta ya pagada ────────────
  if (account.pending <= 0.01) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-green-50 to-elevated flex items-center justify-center p-4">
        <div className="bg-surface rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600" />
          </div>
          <h1 className="text-2xl font-bold text-content mb-2">
            Factura pagada
          </h1>
          <p className="text-dim mb-2">
            La factura #{account.invoiceNumber} ya esta totalmente pagada.
          </p>
          <p className="text-sm text-emerald-700 font-semibold">
            ¡Gracias por tu preferencia!
          </p>
        </div>
      </div>
    );
  }

  // ──────────── Reporte enviado ────────────
  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-green-50 to-elevated flex items-center justify-center p-4">
        <div className="bg-surface rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600" />
          </div>
          <h1 className="text-2xl font-bold text-content mb-2">
            ¡Reporte enviado!
          </h1>
          <p className="text-dim mb-6">
            Recibimos tu reporte de pago. El equipo de el establecimiento lo
            verificara y se pondra en contacto contigo.
          </p>
          <div className="bg-emerald-50 rounded-xl p-4 text-left text-sm space-y-1">
            <p className="text-dim">
              <span className="font-semibold text-content">Factura:</span>{' '}
              #{account.invoiceNumber}
            </p>
            <p className="text-dim">
              <span className="font-semibold text-content">Monto:</span>{' '}
              {formatCurrency(parseFloat(amountUsd))}
              {amountBs && ` · ${formatBs(parseFloat(amountBs))}`}
            </p>
            <p className="text-dim">
              <span className="font-semibold text-content">Metodo:</span>{' '}
              {paymentMethodLabels[method]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 text-sm text-amber-600 hover:text-amber-700 font-semibold underline"
          >
            Reportar otro pago
          </button>
        </div>
      </div>
    );
  }

  // ──────────── Formulario ────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 py-8 px-4">
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-amber-500/30">
            <DollarSign className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-amber-700 to-orange-600 bg-clip-text text-transparent">
            Reportar Pago
          </h1>
          <p className="text-amber-700/80 text-sm mt-1">Caolis POS</p>
        </div>

        {/* Info de la cuenta */}
        <div className="bg-surface/90 backdrop-blur-sm rounded-2xl shadow-lg border border-amber-100 p-5 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-semibold text-amber-600 uppercase tracking-wide">
              Cuenta a pagar
            </span>
          </div>
          <p className="text-lg font-bold text-content mb-1">
            #{account.invoiceNumber}
          </p>
          <div className="flex items-center gap-1.5 text-dim text-sm mb-3">
            <User className="w-3.5 h-3.5" />
            {account.customerName}
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-amber-100">
            <div>
              <p className="text-[10px] text-dim uppercase">Total</p>
              <p className="text-sm font-bold text-content">
                {formatCurrency(account.amount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-dim uppercase">Pagado</p>
              <p className="text-sm font-bold text-emerald-600">
                {formatCurrency(account.paidAmount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-dim uppercase">Pendiente</p>
              <p className="text-sm font-bold text-red-600">
                {formatCurrency(account.pending)}
              </p>
            </div>
          </div>
          <p className="text-xs text-dim mt-3">
            Vence: {formatDate(account.dueDate)}
          </p>
        </div>

        {/* Tasa BCV */}
        <div className="bg-elevated border border-blue-200 rounded-xl p-3 mb-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] text-blue-600 font-semibold uppercase">Tasa BCV</p>
            <p className="text-base font-bold text-blue-900">
              {bcvRate > 0 ? `Bs. ${bcvRate.toFixed(2)} / USD` : 'Cargando...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadBcvRate()}
            disabled={loadingBcv}
            className="p-2 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 transition-colors disabled:opacity-50"
            title="Actualizar tasa"
          >
            <RefreshCw className={`w-4 h-4 ${loadingBcv ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Datos del Pago Movil (solo cuando es pago movil) */}
        {isPagoMovil && (
          <div className="bg-surface rounded-2xl shadow-lg border-2 border-amber-300 overflow-hidden mb-4">
            <div className="bg-gradient-to-r from-blue-700 to-blue-900 px-4 py-2.5">
              <p className="text-white font-bold text-center text-sm tracking-wider">
                PAGO MÓVIL
              </p>
            </div>
            <div className="p-5 flex flex-col items-center">
              {/* QR Code */}
              <div className="mb-3 p-2 bg-surface rounded-xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/pago-movil-qr.png"
                  alt="QR Pago Movil BNC"
                  width={180}
                  height={180}
                  className="w-44 h-44"
                />
              </div>

              {/* Datos */}
              <div className="w-full space-y-2 text-center">
                <p className="font-bold text-content">{PAGO_MOVIL_DESTINO.banco}</p>

                <button
                  type="button"
                  onClick={() => handleCopy(PAGO_MOVIL_DESTINO.telefono, 'telefono')}
                  className="w-full flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 hover:bg-amber-100 transition-colors"
                >
                  <div className="text-left">
                    <p className="text-[10px] text-amber-700 uppercase font-semibold">
                      Teléfono
                    </p>
                    <p className="text-base font-bold text-amber-900">
                      {PAGO_MOVIL_DESTINO.telefono}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-amber-600">
                    {copied === 'telefono' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar
                      </>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy(PAGO_MOVIL_DESTINO.cedula, 'cedula')}
                  className="w-full flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 hover:bg-amber-100 transition-colors"
                >
                  <div className="text-left">
                    <p className="text-[10px] text-amber-700 uppercase font-semibold">
                      Cédula de Identidad
                    </p>
                    <p className="text-base font-bold text-amber-900">
                      {PAGO_MOVIL_DESTINO.cedula}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-amber-600">
                    {copied === 'cedula' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar
                      </>
                    )}
                  </div>
                </button>

                {bcvRate > 0 && amountUsd && (
                  <button
                    type="button"
                    onClick={() => handleCopy(parseFloat(amountBs).toFixed(2), 'monto')}
                    className="w-full flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 hover:bg-emerald-100 transition-colors"
                  >
                    <div className="text-left">
                      <p className="text-[10px] text-emerald-700 uppercase font-semibold">
                        Monto a pagar
                      </p>
                      <p className="text-base font-bold text-emerald-900">
                        {formatBs(parseFloat(amountBs) || 0)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-emerald-600">
                      {copied === 'monto' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar
                        </>
                      )}
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Formulario */}
        <form
          onSubmit={handleSubmit}
          className="bg-surface/90 backdrop-blur-sm rounded-2xl shadow-lg border border-amber-100 p-5 space-y-4"
        >
          {/* Metodo de pago */}
          <div>
            <label className="block text-xs font-semibold text-dim mb-1.5">
              Método de pago *
            </label>
            <select
              value={method}
              onChange={(e) => {
                const newMethod = e.target.value as PaymentMethodEnum;
                setMethod(newMethod);
                setCurrency(
                  newMethod === PaymentMethodEnum.PAGO_MOVIL ||
                    newMethod === PaymentMethodEnum.CASH_BS ||
                    newMethod === PaymentMethodEnum.TRANSFER
                    ? 'BS'
                    : 'USD',
                );
              }}
              className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-surface"
              required
            >
              {Object.entries(paymentMethodLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Monto con dual input USD/Bs */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-dim">
                Monto a pagar *
              </label>
              <button
                type="button"
                onClick={handlePayFull}
                className="text-[10px] text-amber-600 hover:text-amber-800 font-semibold underline"
              >
                Pagar todo ({formatCurrency(account.pending)})
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-dim text-sm">
                    $
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={account.pending}
                    value={amountUsd}
                    onChange={(e) => handleAmountUsdChange(e.target.value)}
                    className={`w-full border rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                      currency === 'USD'
                        ? 'border-amber-400 ring-2 ring-amber-200'
                        : 'border-line focus:ring-amber-500'
                    }`}
                    placeholder="0.00"
                    required={currency === 'USD'}
                    onFocus={() => setCurrency('USD')}
                  />
                </div>
                <p className="text-[10px] text-dim mt-0.5 text-center">USD</p>
              </div>
              <div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-dim text-sm">
                    Bs
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={amountBs}
                    onChange={(e) => handleAmountBsChange(e.target.value)}
                    disabled={bcvRate <= 0}
                    className={`w-full border rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 disabled:bg-elevated disabled:cursor-not-allowed ${
                      currency === 'BS'
                        ? 'border-amber-400 ring-2 ring-amber-200'
                        : 'border-line focus:ring-amber-500'
                    }`}
                    placeholder="0.00"
                    onFocus={() => setCurrency('BS')}
                  />
                </div>
                <p className="text-[10px] text-dim mt-0.5 text-center">Bolívares</p>
              </div>
            </div>
            {usesBs && bcvRate <= 0 && (
              <p className="text-[10px] text-red-500 mt-1">
                Se requiere la tasa BCV para este metodo de pago
              </p>
            )}
          </div>

          {/* Fecha del pago */}
          <div>
            <label className="block text-xs font-semibold text-dim mb-1.5">
              Fecha del pago *
            </label>
            <input
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              required
              max={new Date().toISOString().split('T')[0]}
            />
          </div>

          {/* Referencia */}
          {needsReference && (
            <div>
              <label className="block text-xs font-semibold text-dim mb-1.5">
                Número de referencia *
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
                placeholder="Ej: 123456789"
              />
              <p className="text-[10px] text-dim mt-0.5">
                La referencia debe ser unica (no haberse usado en otro pago)
              </p>
            </div>
          )}

          {/* Cuenta destino (solo pago movil) */}
          {isPagoMovil && (
            <div>
              <label className="block text-xs font-semibold text-dim mb-1.5">
                ¿A que cuenta pagó? *
              </label>
              <select
                value={destinationAccount}
                onChange={(e) => setDestinationAccount(e.target.value)}
                className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-surface"
                required
              >
                <option value={PAGO_MOVIL_DESTINO.telefono}>
                  {PAGO_MOVIL_DESTINO.telefono} — BNC (Principal)
                </option>
              </select>
            </div>
          )}

          {/* Datos pago movil (origen) */}
          {isPagoMovil && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-dim mb-1.5">
                  Tu teléfono *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="04141234567"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-dim mb-1.5">
                  Tu cédula
                </label>
                <input
                  type="text"
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value.toUpperCase())}
                  className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="V12345678"
                />
              </div>
            </div>
          )}

          {/* Banco origen */}
          {(isPagoMovil || method === PaymentMethodEnum.TRANSFER) && (
            <div>
              <label className="block text-xs font-semibold text-dim mb-1.5">
                Banco origen *
              </label>
              <select
                value={banco}
                onChange={(e) => setBanco(e.target.value)}
                className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-surface"
                required
              >
                <option value="">Seleccionar banco...</option>
                {VENEZUELAN_BANKS.map((bank) => (
                  <option key={bank.code} value={bank.code}>
                    {bank.code} - {bank.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Imagen del comprobante */}
          <div>
            <label className="block text-xs font-semibold text-dim mb-1.5">
              Comprobante (foto) *
            </label>
            <div className="border-2 border-dashed border-amber-300 rounded-lg p-4 text-center bg-amber-50/50 hover:bg-amber-50 transition-colors cursor-pointer relative">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="absolute inset-0 opacity-0 cursor-pointer"
                required
              />
              {imagePreview ? (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreview}
                    alt="Vista previa"
                    className="max-h-40 mx-auto rounded-lg"
                  />
                  <p className="text-xs text-amber-700 flex items-center justify-center gap-1">
                    <ImageIcon className="w-3 h-3" />
                    Toca para cambiar
                  </p>
                </div>
              ) : (
                <div className="py-4">
                  <Upload className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                  <p className="text-sm font-medium text-amber-800">
                    Toca para adjuntar foto
                  </p>
                  <p className="text-xs text-amber-600 mt-1">
                    Máximo 5MB · JPG, PNG
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Notas */}
          <div>
            <label className="block text-xs font-semibold text-dim mb-1.5">
              Notas (opcional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              placeholder="Información adicional..."
            />
          </div>

          {/* Datos del reportante */}
          <div className="pt-3 border-t border-amber-100">
            <p className="text-xs font-semibold text-dim mb-2">
              Tus datos de contacto
            </p>
            <div className="space-y-3">
              <input
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="Tu nombre"
              />
              <input
                type="tel"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                className="w-full border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="Tu teléfono (WhatsApp)"
              />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-semibold py-3 rounded-lg shadow-lg shadow-amber-500/30 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Enviando reporte...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Enviar reporte
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-amber-700/60 mt-6">
          Caolis POS
        </p>
      </div>
    </div>
  );
}
