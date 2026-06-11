'use client';
import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Employee } from '@/modelTypes/employee';
import { useAccountsReceivableByCustomer } from '@/hooks/useAccountsReceivable';
import { useCreatePayroll } from '@/hooks/usePayroll';
import { useUpdateAccountsReceivable } from '@/hooks/useAccountsReceivable';
import { api } from '@/services/api/apiClient';
import { CheckCircle2, Upload, Loader2, AlertCircle, XIcon, ExternalLink } from 'lucide-react';

interface WeeklyPayrollRowProps {
  employee: Employee;
  weekStart: Date;
  weekEnd: Date;
  bcvRate: number;
  onPaid: (employeeId: string) => void;
  alreadyPaid: boolean;
}

function weeklySalary(salary: number): number {
  return Math.round((salary / 4) * 100) / 100;
}

function formatUSD(n: number) {
  return `$${n.toFixed(2)}`;
}

function formatBs(n: number, rate: number) {
  return `Bs ${(n * rate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function WeeklyPayrollRow({
  employee,
  weekStart,
  weekEnd,
  bcvRate,
  onPaid,
  alreadyPaid,
}: WeeklyPayrollRowProps) {
  const { data: arItems = [] } = useAccountsReceivableByCustomer(
    employee.customerId ?? '',
  );
  const pendingAR = arItems.filter(
    (ar) => ar.status === 'pending' && ar.amount > (ar.paidAmount ?? 0) && !ar.isMerged,
  );

  const [selectedARIds, setSelectedARIds] = useState<Set<string>>(new Set());
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createPayroll = useCreatePayroll();
  const updateAR = useUpdateAccountsReceivable();

  const EMPLOYEE_DISCOUNT = 0.1; // 10% descuento en consumos

  const gross = weeklySalary(employee.salary ?? 0);
  const deductionTotal = pendingAR
    .filter((ar) => selectedARIds.has(ar.id))
    .reduce((sum, ar) => sum + (ar.amount - (ar.paidAmount ?? 0)) * (1 - EMPLOYEE_DISCOUNT), 0);
  const netUSD = Math.max(0, gross - deductionTotal);

  const toggleAR = (id: string) => {
    setSelectedARIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    const reader = new FileReader();
    reader.onload = () => setProofPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handlePay = async () => {
    setIsProcessing(true);
    setError(null);
    try {
      // 1. Subir comprobante si hay
      let proofUrl: string | undefined;
      if (proofFile && proofPreview) {
        const ext = proofFile.name.split('.').pop()?.toLowerCase() ?? 'jpg';
        const res = await api.post<{ url: string }>('/api/uploads/image', {
          category: 'payroll-proofs',
          subPath: employee.id,
          imageBase64: proofPreview,
          extension: ext,
        });
        proofUrl = res.url;
      }

      // 2. Construir expenseDeductions (con 10% descuento empleado)
      const selectedAR = pendingAR.filter((ar) => selectedARIds.has(ar.id));
      const expenseDeductions = selectedAR.map((ar) => ({
        accountReceivableId: ar.id,
        amount: Math.round((ar.amount - (ar.paidAmount ?? 0)) * (1 - EMPLOYEE_DISCOUNT) * 100) / 100,
        description: ar.description ?? ar.invoiceNumber,
      }));

      // 3. Crear registro de nómina
      await createPayroll.mutateAsync({
        employeeId: employee.id,
        period: {
          startDate: weekStart,
          endDate: weekEnd,
          month: weekStart.getMonth() + 1,
          year: weekStart.getFullYear(),
        },
        salary: { baseSalary: gross, overtime: 0, bonuses: 0, commissions: 0 },
        deductions: { taxes: 0, socialSecurity: 0, insurance: 0, other: deductionTotal },
        grossPay: gross,
        netPay: netUSD,
        status: 'paid',
        paymentDate: new Date(),
        proofUrl,
        expenseDeductions,
        notes:
          expenseDeductions.length > 0
            ? `Descontado: ${expenseDeductions.map((d) => d.description).join(', ')}`
            : undefined,
      } as any);

      // 4. Marcar AR como pagadas
      for (const ar of selectedAR) {
        await updateAR.mutateAsync({
          id: ar.id,
          data: { paidAmount: ar.amount, status: 'paid' },
        });
      }

      onPaid(employee.id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al procesar el pago';
      setError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const fullName = `${employee.firstName} ${employee.lastName}`;

  if (alreadyPaid) {
    return (
      <tr className="border-b border-line/30 bg-ok/5">
        <td className="px-4 py-3">
          <p className="font-medium text-sm text-content">{fullName}</p>
          <p className="text-xs text-dim">{employee.position}</p>
        </td>
        <td className="px-4 py-3 text-sm text-dim">{employee.department}</td>
        <td className="px-4 py-3 text-sm">{formatUSD(gross)}</td>
        <td className="px-4 py-3 text-sm text-dim">—</td>
        <td className="px-4 py-3 text-sm font-semibold text-ok">{formatUSD(gross)}</td>
        <td className="px-4 py-3 text-xs text-ok">{formatBs(gross, bcvRate)}</td>
        <td className="px-4 py-3" colSpan={2}>
          <span className="inline-flex items-center gap-1 text-xs text-ok font-medium">
            <CheckCircle2 className="h-4 w-4" />
            Pagado esta semana
          </span>
        </td>
      </tr>
    );
  }

  const confirmModalPortal = showConfirm && typeof document !== 'undefined'
    ? createPortal(
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-sm border border-line">
            <div className="flex items-center justify-between p-5 border-b border-line">
              <h2 className="font-semibold text-content">Confirmar pago</h2>
              <button onClick={() => setShowConfirm(false)} className="text-dim hover:text-content">
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm text-content font-medium">{fullName}</p>
              <div className="bg-elevated/50 rounded-xl p-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-dim">Sueldo semana</span>
                  <span className="font-medium">{formatUSD(gross)}</span>
                </div>
                {deductionTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-dim">Consumos (−10% dto.)</span>
                    <span className="text-danger font-medium">-{formatUSD(deductionTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1.5">
                  <span className="font-semibold text-content">Neto a pagar</span>
                  <span className="font-bold text-content">{formatUSD(netUSD)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-dim">En Bs</span>
                  <span className="font-bold text-ok">{formatBs(netUSD, bcvRate)}</span>
                </div>
              </div>
              {!proofFile && (
                <p className="text-xs text-accent">Sin comprobante adjunto</p>
              )}
            </div>
            <div className="flex gap-3 p-5 border-t border-line">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 px-3 py-2 rounded-xl border border-line text-sm font-medium text-content hover:bg-elevated transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => { setShowConfirm(false); void handlePay(); }}
                disabled={isProcessing}
                className="flex-1 px-3 py-2 rounded-xl bg-ok text-white text-sm font-medium hover:bg-ok/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Confirmar pago
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
    <tr className="border-b border-line/30 hover:bg-elevated/30 transition-colors align-top">
      {/* Empleado */}
      <td className="px-4 py-3">
        <p className="font-medium text-sm text-content">{fullName}</p>
        <p className="text-xs text-dim">{employee.position}</p>
      </td>

      {/* Departamento */}
      <td className="px-4 py-3 text-sm text-dim">{employee.department}</td>

      {/* Sueldo semana */}
      <td className="px-4 py-3 text-sm font-medium">{formatUSD(gross)}</td>

      {/* Deudas pendientes */}
      <td className="px-4 py-3">
        {!employee.customerId ? (
          <span className="text-xs text-dim">Sin cuenta</span>
        ) : pendingAR.length === 0 ? (
          <span className="text-xs text-ok">Sin deudas</span>
        ) : (
          <div className="space-y-1">
            {pendingAR.map((ar) => {
              const pending = ar.amount - (ar.paidAmount ?? 0);
              const discounted = Math.round(pending * (1 - EMPLOYEE_DISCOUNT) * 100) / 100;
              return (
                <label key={ar.id} className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedARIds.has(ar.id)}
                    onChange={() => toggleAR(ar.id)}
                    className="mt-0.5 accent-danger"
                  />
                  <div>
                    <p className="text-xs text-danger font-medium leading-tight">
                      -{formatUSD(discounted)}
                      <span className="text-[10px] text-dim line-through ml-1">{formatUSD(pending)}</span>
                    </p>
                    <p className="text-[10px] text-ok leading-tight">-10% empleado</p>
                    <Link
                      href={`/private/accounts-receivable/${ar.id}`}
                      target="_blank"
                      className="inline-flex items-center gap-0.5 text-[10px] text-accent hover:text-accent/80 leading-tight truncate max-w-[140px] underline underline-offset-2"
                    >
                      {ar.description ?? ar.invoiceNumber}
                      <ExternalLink className="h-2.5 w-2.5 flex-shrink-0" />
                    </Link>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </td>

      {/* Neto USD */}
      <td className="px-4 py-3">
        <p className="text-sm font-bold text-content">{formatUSD(netUSD)}</p>
        {deductionTotal > 0 && (
          <p className="text-[10px] text-danger">-{formatUSD(deductionTotal)}</p>
        )}
      </td>

      {/* Neto Bs */}
      <td className="px-4 py-3">
        <p className="text-sm font-bold text-ok">{formatBs(netUSD, bcvRate)}</p>
      </td>

      {/* Comprobante */}
      <td className="px-4 py-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf"
          onChange={handleFileChange}
          className="hidden"
        />
        {proofPreview ? (
          <button
            onClick={() => {
              setProofFile(null);
              setProofPreview(null);
            }}
            className="text-xs text-ok underline"
          >
            ✓ Adjunto
          </button>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 text-xs text-dim hover:text-content transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            Adjuntar
          </button>
        )}
      </td>

      {/* Acción */}
      <td className="px-4 py-3">
        <div className="space-y-1">
          <button
            onClick={() => setShowConfirm(true)}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok text-white text-xs font-medium hover:bg-ok/90 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Pagar
          </button>
          {error && (
            <p className="text-[10px] text-danger flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {error.slice(0, 40)}
            </p>
          )}
        </div>
      </td>

    </tr>
    {confirmModalPortal}
    </>
  );
}
