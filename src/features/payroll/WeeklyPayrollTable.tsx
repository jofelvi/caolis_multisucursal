'use client';
import { useState, useEffect } from 'react';
import {
  startOfWeek, endOfWeek, addWeeks, subWeeks, format,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useActiveEmployees } from '@/hooks/useEmployees';
import { usePayroll } from '@/hooks/usePayroll';
import WeeklyPayrollRow from './WeeklyPayrollRow';

function getWeekRange(date: Date) {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  const end = endOfWeek(date, { weekStartsOn: 1 });
  return { start, end };
}

export default function WeeklyPayrollTable() {
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [bcvRate, setBcvRate] = useState<number>(0);
  const [loadingRate, setLoadingRate] = useState(true);
  const [paidThisSession, setPaidThisSession] = useState<Set<string>>(new Set());

  const { start: weekStart, end: weekEnd } = getWeekRange(currentWeek);
  const { data: employees = [], isLoading: loadingEmployees } = useActiveEmployees();
  const { data: allPayrolls = [] } = usePayroll();

  const loadBcvRate = async () => {
    setLoadingRate(true);
    try {
      const res = await fetch('/api/bcv-rate');
      const data = await res.json();
      if (data.success && data.rate) setBcvRate(data.rate);
    } catch {
      // mantener último valor
    } finally {
      setLoadingRate(false);
    }
  };

  useEffect(() => { void loadBcvRate(); }, []);

  // Empleados ya pagados esta semana (en BD o en esta sesión)
  const paidEmployeeIds = new Set<string>([
    ...Array.from(paidThisSession),
    ...allPayrolls
      .filter((p) => {
        if (p.status !== 'paid') return false;
        const pStart = new Date(p.period.startDate);
        return pStart >= weekStart && pStart <= weekEnd;
      })
      .map((p) => p.employeeId),
  ]);

  const handlePaid = (employeeId: string) => {
    setPaidThisSession((prev) => new Set([...prev, employeeId]));
  };

  const weekLabel = `${format(weekStart, 'd', { locale: es })} - ${format(weekEnd, 'd MMM yyyy', { locale: es })}`;

  const totalGross = employees.reduce(
    (s, e) => s + Math.round(((e.salary ?? 0) / 4) * 100) / 100,
    0,
  );

  return (
    <div className="space-y-4">
      {/* Header: selector de semana + tasa BCV */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentWeek(subWeeks(currentWeek, 1))}
            className="p-2 rounded-xl hover:bg-elevated transition-colors text-dim hover:text-content"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="px-4 py-2 bg-elevated rounded-xl">
            <p className="text-sm font-semibold text-content capitalize">{weekLabel}</p>
          </div>
          <button
            onClick={() => setCurrentWeek(addWeeks(currentWeek, 1))}
            className="p-2 rounded-xl hover:bg-elevated transition-colors text-dim hover:text-content"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 px-4 py-2 bg-ok/10 border border-ok/20 rounded-xl">
          {loadingRate ? (
            <span className="text-xs text-dim animate-pulse">Cargando tasa...</span>
          ) : (
            <>
              <div>
                <p className="text-xs text-dim">Tasa BCV</p>
                <p className="text-sm font-bold text-ok">
                  Bs {bcvRate.toLocaleString('es-VE', { minimumFractionDigits: 2 })} /USD
                </p>
              </div>
              <button
                onClick={loadBcvRate}
                className="p-1.5 rounded-lg hover:bg-ok/20 transition-colors text-ok"
                title="Actualizar tasa"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabla */}
      <div className="bg-surface rounded-2xl border border-line overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-line bg-elevated/50">
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Empleado</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Dpto.</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Sueldo semana</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Deudas (descontar)</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Neto USD</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Neto Bs</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Comprobante</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-dim uppercase tracking-wide">Acción</th>
              </tr>
            </thead>
            <tbody>
              {loadingEmployees ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-dim text-sm">
                    Cargando empleados...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center text-dim text-sm">
                    No hay empleados activos
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <WeeklyPayrollRow
                    key={emp.id}
                    employee={emp}
                    weekStart={weekStart}
                    weekEnd={weekEnd}
                    bcvRate={bcvRate}
                    onPaid={handlePaid}
                    alreadyPaid={paidEmployeeIds.has(emp.id)}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Totales */}
        {!loadingEmployees && employees.length > 0 && bcvRate > 0 && (
          <div className="border-t border-line px-6 py-4 bg-elevated/30 flex flex-wrap gap-6">
            <div>
              <p className="text-xs text-dim">Total bruto semana</p>
              <p className="text-base font-bold text-content">${totalGross.toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs text-dim">En Bs (aprox.)</p>
              <p className="text-base font-bold text-ok">
                Bs {(totalGross * bcvRate).toLocaleString('es-VE', {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}
              </p>
            </div>
            <div>
              <p className="text-xs text-dim">Empleados activos</p>
              <p className="text-base font-bold text-content">{employees.length}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
