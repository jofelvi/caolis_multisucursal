# Nómina Semanal con Vinculación Cliente y Descuentos — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla de nómina semanal que lista todos los empleados activos, calcula su sueldo semanal en USD y Bs (tasa BCV del día), descuenta deudas de su cuenta de cliente vinculada, adjunta comprobante de pago y crea registros `Payroll` al procesar.

**Architecture:** Se agregan `customerId` al schema de Employee (vínculo permanente) y `proofUrl + expenseDeductions` al schema de Payroll. El frontend añade dos tabs en `/private/payroll`: "Nómina Semanal" (nueva tabla por empleado) e "Historial" (lista existente). Cada fila de empleado carga su AR via `useAccountsReceivableByCustomer`, calcula neto USD y Bs, permite subir comprobante via `POST /api/uploads/image`, y al pagar crea el Payroll + marca las AR como pagadas.

**Tech Stack:** NestJS + Mongoose (backend), Next.js 15 + React Query + Tailwind + lucide-react (frontend), `POST /api/uploads/image` (comprobante), `/api/bcv-rate` (tasa del día).

---

## File Map

| Acción | Archivo |
|--------|---------|
| Modificar | `apps/api/src/modules/employees/schemas/employee.schema.ts` |
| Modificar | `apps/api/src/modules/payroll/schemas/payroll.schema.ts` |
| Modificar | `apps/api/src/modules/payroll/dto/create-payroll.dto.ts` |
| Modificar | `src/modelTypes/employee.ts` |
| Modificar | `src/modelTypes/payroll.ts` |
| Modificar | `src/app/private/employees/[id]/page.tsx` |
| Crear | `src/features/payroll/WeeklyPayrollRow.tsx` |
| Crear | `src/features/payroll/WeeklyPayrollTable.tsx` |
| Modificar | `src/app/private/payroll/page.tsx` |

---

### Task 1: Backend — schemas + DTO + build + deploy

**Files:**
- Modify: `apps/api/src/modules/employees/schemas/employee.schema.ts`
- Modify: `apps/api/src/modules/payroll/schemas/payroll.schema.ts`
- Modify: `apps/api/src/modules/payroll/dto/create-payroll.dto.ts`

- [ ] **Agregar `customerId` al Employee schema**

En `apps/api/src/modules/employees/schemas/employee.schema.ts`, agregar DESPUÉS del campo `pin`:

```typescript
  @Prop()
  customerId?: string;
```

- [ ] **Agregar `proofUrl` y `expenseDeductions` al Payroll schema**

En `apps/api/src/modules/payroll/schemas/payroll.schema.ts`, agregar DESPUÉS del campo `notes`:

```typescript
  @Prop()
  proofUrl?: string;

  @Prop([
    {
      accountReceivableId: String,
      amount: Number,
      description: String,
    },
  ])
  expenseDeductions?: Array<{
    accountReceivableId: string;
    amount: number;
    description: string;
  }>;
```

- [ ] **Agregar los nuevos campos al CreatePayrollDto**

En `apps/api/src/modules/payroll/dto/create-payroll.dto.ts`, agregar al final de la clase `CreatePayrollDto` (antes del cierre `}`), y agregar el import de `ValidateNested`, `Type` si no están:

```typescript
  @ApiPropertyOptional({ example: 'https://arena-api.odincodex.com/uploads/payroll-proofs/xxx.jpg' })
  @IsOptional()
  @IsString()
  proofUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  expenseDeductions?: Array<{
    accountReceivableId: string;
    amount: number;
    description: string;
  }>;
```

- [ ] **Build con PowerShell**

```powershell
cd apps/api
..\..\node_modules\.bin\nest build
```

Verificar que existe `apps/api/dist/modules/payroll/schemas/payroll.schema.js`.

- [ ] **Deploy al VPS**

```bash
cd c:\Users\jofel\RepositoriosPersonales\arenaRestobar-pos
tar -czf /tmp/arena-api-dist.tar.gz -C apps/api dist
scp /tmp/arena-api-dist.tar.gz root@147.93.183.76:/tmp/
ssh root@147.93.183.76 "cd /var/www/arena-api && tar -xzf /tmp/arena-api-dist.tar.gz && pm2 restart arena-api"
ssh root@147.93.183.76 "pm2 logs arena-api --lines 8 --nostream 2>&1 | tail -5"
```

Esperado: `online`, sin errores.

- [ ] **Commit**

```bash
git add apps/api/src/modules/employees/schemas/employee.schema.ts
git add apps/api/src/modules/payroll/schemas/payroll.schema.ts
git add apps/api/src/modules/payroll/dto/create-payroll.dto.ts
git commit -m "feat(payroll): customerId en employee + proofUrl + expenseDeductions en payroll"
```

---

### Task 2: Frontend — tipos TypeScript actualizados

**Files:**
- Modify: `src/modelTypes/employee.ts`
- Modify: `src/modelTypes/payroll.ts`

- [ ] **Agregar `customerId` al tipo Employee**

Lee `src/modelTypes/employee.ts`. Agregar `customerId?: string` en la interface `Employee` después del campo `pin`:

```typescript
  customerId?: string;
```

- [ ] **Agregar `proofUrl` y `expenseDeductions` al tipo Payroll**

Lee `src/modelTypes/payroll.ts`. Agregar al final de la interface `Payroll` (antes del cierre `}`):

```typescript
  proofUrl?: string;
  expenseDeductions?: Array<{
    accountReceivableId: string;
    amount: number;
    description: string;
  }>;
```

- [ ] **Commit**

```bash
git add src/modelTypes/employee.ts src/modelTypes/payroll.ts
git commit -m "feat(payroll): tipos Employee.customerId + Payroll.proofUrl/expenseDeductions"
```

---

### Task 3: Vincular cliente en página de detalle del empleado

**Files:**
- Modify: `src/app/private/employees/[id]/page.tsx`

- [ ] **Leer el archivo actual**

Lee `src/app/private/employees/[id]/page.tsx` completo para entender su estructura.

- [ ] **Agregar imports necesarios**

Al inicio del archivo, agregar:

```typescript
import { useCustomers } from '@/hooks/useCustomers';
import { useUpdateEmployee } from '@/hooks/useEmployees';
import { Customer } from '@/modelTypes/customer';
import { LinkIcon, UserSearchIcon } from 'lucide-react';
```

- [ ] **Agregar estado para el modal de vinculación**

Dentro del componente `EmployeeDetailPage`, después de los estados existentes:

```typescript
const [showLinkModal, setShowLinkModal] = useState(false);
const [customerSearch, setCustomerSearch] = useState('');
const { data: customers = [] } = useCustomers();
const updateEmployee = useUpdateEmployee();
```

- [ ] **Agregar sección "Cuenta de Cliente Vinculada" en la columna derecha**

En la columna derecha (después del card de "Acciones Rápidas"), agregar este card:

```tsx
{/* Cuenta de cliente vinculada */}
<Card>
  <CardHeader>
    <CardTitle className="text-base flex items-center gap-2">
      <LinkIcon className="h-4 w-4 text-brand" />
      Cuenta de Cliente
    </CardTitle>
  </CardHeader>
  <CardContent className="space-y-3">
    {employee.customerId ? (
      <div className="p-2.5 rounded-lg bg-ok/10 border border-ok/20">
        <p className="text-xs text-ok/70">Cliente vinculado</p>
        <CustomerLinkedName customerId={employee.customerId} />
      </div>
    ) : (
      <p className="text-xs text-dim">Sin cuenta vinculada</p>
    )}
    <Button
      variant="outline"
      size="sm"
      className="w-full justify-start"
      onClick={() => setShowLinkModal(true)}
    >
      <UserSearchIcon className="h-4 w-4 mr-2" />
      {employee.customerId ? 'Cambiar cliente' : 'Vincular cliente'}
    </Button>
  </CardContent>
</Card>
```

- [ ] **Agregar componente auxiliar `CustomerLinkedName`**

Antes del componente principal `EmployeeDetailPage`, agregar:

```typescript
function CustomerLinkedName({ customerId }: { customerId: string }) {
  const { data: customers = [] } = useCustomers();
  const customer = customers.find((c) => c.id === customerId);
  return (
    <p className="text-sm font-medium text-ok">
      {customer ? customer.name : customerId}
    </p>
  );
}
```

- [ ] **Agregar modal de vinculación**

Al final del JSX principal (antes del último cierre `</div>`), agregar:

```tsx
{/* Modal vincular cliente */}
{showLinkModal && (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
    <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-md border border-line">
      <div className="flex items-center justify-between p-5 border-b border-line">
        <h2 className="font-semibold text-content">Vincular Cuenta de Cliente</h2>
        <button onClick={() => { setShowLinkModal(false); setCustomerSearch(''); }}
          className="text-dim hover:text-content">
          <XIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="p-5 space-y-3">
        <input
          type="text"
          placeholder="Buscar por nombre..."
          value={customerSearch}
          onChange={(e) => setCustomerSearch(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content focus:outline-none focus:ring-2 focus:ring-brand/30 text-sm"
          autoFocus
        />
        <div className="max-h-64 overflow-y-auto space-y-1">
          {customers
            .filter((c) =>
              c.name.toLowerCase().includes(customerSearch.toLowerCase())
            )
            .slice(0, 20)
            .map((c) => (
              <button
                key={c.id}
                onClick={async () => {
                  await updateEmployee.mutateAsync({
                    id: employee.id,
                    data: { customerId: c.id },
                  });
                  setShowLinkModal(false);
                  setCustomerSearch('');
                }}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-elevated transition-colors text-sm"
              >
                <span className="font-medium text-content">{c.name}</span>
                {c.phone && <span className="text-dim ml-2">{c.phone}</span>}
              </button>
            ))}
          {customers.filter((c) =>
            c.name.toLowerCase().includes(customerSearch.toLowerCase())
          ).length === 0 && (
            <p className="text-center text-dim text-sm py-4">Sin resultados</p>
          )}
        </div>
        {employee.customerId && (
          <button
            onClick={async () => {
              await updateEmployee.mutateAsync({
                id: employee.id,
                data: { customerId: null },
              });
              setShowLinkModal(false);
            }}
            className="w-full text-center text-xs text-danger hover:underline py-1"
          >
            Quitar vinculación
          </button>
        )}
      </div>
    </div>
  </div>
)}
```

Asegúrate que `XIcon` está importado de lucide-react (probablemente ya lo está).

- [ ] **Commit**

```bash
git add src/app/private/employees/[id]/page.tsx
git commit -m "feat(employees): vincular cuenta de cliente permanente desde perfil del empleado"
```

---

### Task 4: Componente WeeklyPayrollRow — fila por empleado

**Files:**
- Create: `src/features/payroll/WeeklyPayrollRow.tsx`

- [ ] **Crear el componente**

Crear `src/features/payroll/WeeklyPayrollRow.tsx`:

```typescript
'use client';
import { useState, useRef } from 'react';
import { Employee } from '@/modelTypes/employee';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import { useAccountsReceivableByCustomer } from '@/hooks/useAccountsReceivable';
import { useCreatePayroll } from '@/hooks/usePayroll';
import { useUpdateAccountsReceivable } from '@/hooks/useAccountsReceivable';
import { api } from '@/services/api/apiClient';
import { CheckCircle2, Upload, Loader2, AlertCircle } from 'lucide-react';

interface WeeklyPayrollRowProps {
  employee: Employee;
  weekStart: Date;
  weekEnd: Date;
  bcvRate: number;
  onPaid: (employeeId: string) => void;
  alreadyPaid: boolean;
}

function weeklySalary(salary: number): number {
  return Math.round((salary / 4.33) * 100) / 100;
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
  const pendingAR = arItems.filter((ar) => ar.status === 'pending' && ar.amount > (ar.paidAmount ?? 0));

  const [selectedARIds, setSelectedARIds] = useState<Set<string>>(new Set());
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createPayroll = useCreatePayroll();
  const updateAR = useUpdateAccountsReceivable();

  const gross = weeklySalary(employee.salary ?? 0);
  const deductionTotal = pendingAR
    .filter((ar) => selectedARIds.has(ar.id))
    .reduce((sum, ar) => sum + (ar.amount - (ar.paidAmount ?? 0)), 0);
  const netUSD = Math.max(0, gross - deductionTotal);
  const netBs = netUSD * bcvRate;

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

      // 2. Construir expenseDeductions
      const selectedAR = pendingAR.filter((ar) => selectedARIds.has(ar.id));
      const expenseDeductions = selectedAR.map((ar) => ({
        accountReceivableId: ar.id,
        amount: ar.amount - (ar.paidAmount ?? 0),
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
        notes: expenseDeductions.length > 0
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

  return (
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
              return (
                <label key={ar.id} className="flex items-start gap-2 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={selectedARIds.has(ar.id)}
                    onChange={() => toggleAR(ar.id)}
                    className="mt-0.5 accent-danger"
                  />
                  <div>
                    <p className="text-xs text-danger font-medium leading-tight">
                      -{formatUSD(pending)}
                    </p>
                    <p className="text-[10px] text-dim leading-tight truncate max-w-[140px]">
                      {ar.description ?? ar.invoiceNumber}
                    </p>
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
            onClick={() => { setProofFile(null); setProofPreview(null); }}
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
            onClick={handlePay}
            disabled={isProcessing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok text-white text-xs font-medium hover:bg-ok/90 transition-colors disabled:opacity-50"
          >
            {isProcessing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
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
  );
}
```

- [ ] **Commit**

```bash
git add src/features/payroll/WeeklyPayrollRow.tsx
git commit -m "feat(payroll): WeeklyPayrollRow — fila con AR, comprobante y pago"
```

---

### Task 5: Componente WeeklyPayrollTable — tabla semanal completa

**Files:**
- Create: `src/features/payroll/WeeklyPayrollTable.tsx`

- [ ] **Crear el componente**

Crear `src/features/payroll/WeeklyPayrollTable.tsx`:

```typescript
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
  const start = startOfWeek(date, { weekStartsOn: 1 }); // Lunes
  const end = endOfWeek(date, { weekStartsOn: 1 });     // Domingo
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

  // Cargar tasa BCV
  const loadBcvRate = async () => {
    setLoadingRate(true);
    try {
      const res = await fetch('/api/bcv-rate');
      const data = await res.json();
      if (data.success && data.rate) setBcvRate(data.rate);
    } catch { /* usar último valor */ }
    finally { setLoadingRate(false); }
  };

  useEffect(() => { void loadBcvRate(); }, []);

  // Detectar qué empleados ya tienen nómina pagada esta semana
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

  return (
    <div className="space-y-4">
      {/* Header semana + tasa BCV */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Navegación de semana */}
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

        {/* Tasa BCV */}
        <div className="flex items-center gap-2 px-4 py-2 bg-ok/10 border border-ok/20 rounded-xl">
          {loadingRate ? (
            <span className="text-xs text-dim animate-pulse">Cargando tasa...</span>
          ) : (
            <>
              <div>
                <p className="text-xs text-dim">Tasa BCV</p>
                <p className="text-sm font-bold text-ok">
                  Bs {bcvRate.toLocaleString('es-VE', { minimumFractionDigits: 2 })}/USD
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
              <p className="text-base font-bold text-content">
                ${employees.reduce((s, e) => s + Math.round((e.salary ?? 0) / 4.33 * 100) / 100, 0).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-xs text-dim">En Bs (aprox.)</p>
              <p className="text-base font-bold text-ok">
                Bs {(employees.reduce((s, e) => s + Math.round((e.salary ?? 0) / 4.33 * 100) / 100, 0) * bcvRate).toLocaleString('es-VE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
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
```

- [ ] **Commit**

```bash
git add src/features/payroll/WeeklyPayrollTable.tsx
git commit -m "feat(payroll): WeeklyPayrollTable — tabla semanal con BCV, totales y navegación"
```

---

### Task 6: Actualizar página de nómina con tabs Semanal | Historial

**Files:**
- Modify: `src/app/private/payroll/page.tsx`

- [ ] **Leer el archivo actual completo**

```bash
cat src/app/private/payroll/page.tsx
```

- [ ] **Agregar imports al inicio del archivo**

Agregar junto a los imports existentes:

```typescript
import WeeklyPayrollTable from '@/features/payroll/WeeklyPayrollTable';
import { CalendarDaysIcon, ListIcon } from 'lucide-react';
```

- [ ] **Agregar estado de tabs al componente**

Dentro de `PayrollPage`, después de los hooks existentes:

```typescript
const [activeTab, setActiveTab] = useState<'weekly' | 'history'>('weekly');
```

- [ ] **Agregar tab switcher en el header**

Busca el header de la página (donde está el botón "Nueva Nómina" o similar). Agrega el tab switcher junto a él:

```tsx
{/* Tab switcher */}
<div className="flex items-center bg-elevated rounded-xl p-1 gap-1">
  <button
    onClick={() => setActiveTab('weekly')}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      activeTab === 'weekly'
        ? 'bg-surface text-content shadow-sm'
        : 'text-dim hover:text-content'
    }`}
  >
    <CalendarDaysIcon className="h-4 w-4" />
    Semanal
  </button>
  <button
    onClick={() => setActiveTab('history')}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      activeTab === 'history'
        ? 'bg-surface text-content shadow-sm'
        : 'text-dim hover:text-content'
    }`}
  >
    <ListIcon className="h-4 w-4" />
    Historial
  </button>
</div>
```

- [ ] **Envolver el contenido existente con la condición de tab**

El contenido actual (filtros + tabla de nóminas) debe mostrarse solo cuando `activeTab === 'history'`. Cuando `activeTab === 'weekly'` mostrar `WeeklyPayrollTable`:

```tsx
{activeTab === 'weekly' ? (
  <WeeklyPayrollTable />
) : (
  <>
    {/* ... todo el contenido actual de filtros y listado de nóminas ... */}
  </>
)}
```

- [ ] **Commit**

```bash
git add src/app/private/payroll/page.tsx
git commit -m "feat(payroll): tabs Semanal/Historial en página de nómina"
```

---

### Task 7: Build y deploy frontend

- [ ] **Verificar archivos nuevos**

```bash
ls src/features/payroll/
```

Esperado: `PayrollForm.tsx`, `WeeklyPayrollRow.tsx`, `WeeklyPayrollTable.tsx`

- [ ] **Deploy via git push**

```bash
git push vps main
```

- [ ] **Monitorear deploy**

```bash
ssh root@147.93.183.76 "tail -25 /var/log/arena-web-deploy.log"
```

Esperado: `=== deploy ok ===` al final.

- [ ] **Smoke test**

1. Ir a `https://app.arenarestobar.com/private/payroll` → aparecen las tabs "Semanal" y "Historial"
2. Tab "Semanal" → muestra tabla con todos los empleados activos, tasa BCV cargada
3. Ir a detalle de un empleado → aparece card "Cuenta de Cliente" con botón "Vincular cliente"
4. Vincular un empleado a un cliente con deudas pendientes
5. Volver a nómina semanal → en la fila de ese empleado aparecen las deudas con checkboxes
6. Marcar una deuda + adjuntar comprobante → "Pagar" → fila cambia a verde "Pagado esta semana"
7. Verificar en `/private/accounts-receivable` que la AR quedó marcada como pagada
