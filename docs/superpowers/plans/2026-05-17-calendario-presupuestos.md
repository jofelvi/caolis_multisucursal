# Calendario de Eventos + Aceptación de Presupuestos — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar botón "Marcar como Aceptado" en presupuestos que registra un abono, crea cuenta por cobrar EVT-XXXXX y muestra el evento en un calendario mensual accesible desde el sidebar y como pestaña en la página de presupuestos.

**Architecture:** Se extiende el modelo `Budget` con campos de abono y un nuevo endpoint `POST /api/budgets/:id/accept` que valida conflicto de fecha, genera el número EVT secuencial, crea el `AccountReceivable` y actualiza el presupuesto atomicamente. El calendario frontend es un grid mensual Tailwind + date-fns sin dependencias nuevas.

**Tech Stack:** NestJS + Mongoose (backend), Next.js 15 + React Query + Tailwind (frontend), date-fns (ya instalado), lucide-react (ya instalado).

---

## File Map

| Acción | Archivo |
|--------|---------|
| Modificar | `apps/api/src/modules/budgets/schemas/budget.schema.ts` |
| Modificar | `apps/api/src/modules/accounts-receivable/schemas/account-receivable.schema.ts` |
| Crear | `apps/api/src/modules/budgets/dto/accept-budget.dto.ts` |
| Modificar | `apps/api/src/modules/budgets/budgets.service.ts` |
| Modificar | `apps/api/src/modules/budgets/budgets.module.ts` |
| Modificar | `apps/api/src/modules/budgets/budgets.controller.ts` |
| Modificar | `src/modelTypes/budget.ts` |
| Modificar | `src/hooks/useBudgets.ts` |
| Crear | `src/features/budgets/AcceptBudgetModal.tsx` |
| Crear | `src/features/budgets/EventCalendar.tsx` |
| Modificar | `src/app/private/budgets/page.tsx` |
| Crear | `src/app/private/calendario/page.tsx` |
| Modificar | `src/shared/constantsRoutes/routes.ts` |
| Modificar | `src/components/sidebar/Sidebar.tsx` |

---

### Task 1: Extender schemas de MongoDB

**Files:**
- Modify: `apps/api/src/modules/budgets/schemas/budget.schema.ts`
- Modify: `apps/api/src/modules/accounts-receivable/schemas/account-receivable.schema.ts`

- [ ] **Agregar campos de abono al Budget schema**

En `apps/api/src/modules/budgets/schemas/budget.schema.ts`, agregar después del campo `invoiceId`:

```typescript
  @Prop()
  abonoAmount?: number;

  @Prop()
  abonoMethod?: string;

  @Prop()
  abonoReference?: string;

  @Prop()
  abonoDate?: Date;

  @Prop()
  accountReceivableId?: string;
```

- [ ] **Agregar `budgetId` al AccountReceivable schema**

En `apps/api/src/modules/accounts-receivable/schemas/account-receivable.schema.ts`, agregar después del campo `lastNotificationChannel`:

```typescript
  @Prop()
  budgetId?: string;
```

- [ ] **Commit**

```bash
git add apps/api/src/modules/budgets/schemas/budget.schema.ts
git add apps/api/src/modules/accounts-receivable/schemas/account-receivable.schema.ts
git commit -m "feat(budgets): agregar campos abono al schema + budgetId en accountReceivable"
```

---

### Task 2: DTO de aceptación + lógica del servicio

**Files:**
- Create: `apps/api/src/modules/budgets/dto/accept-budget.dto.ts`
- Modify: `apps/api/src/modules/budgets/budgets.service.ts`
- Modify: `apps/api/src/modules/budgets/budgets.module.ts`

- [ ] **Crear `accept-budget.dto.ts`**

Crear archivo `apps/api/src/modules/budgets/dto/accept-budget.dto.ts`:

```typescript
import { IsNumber, IsString, IsOptional, Min } from 'class-validator';

export class AcceptBudgetDto {
  @IsNumber()
  @Min(0)
  abonoAmount: number;

  @IsString()
  abonoMethod: string;

  @IsOptional()
  @IsString()
  abonoReference?: string;
}
```

- [ ] **Inyectar AccountReceivable en BudgetsModule**

Leer `apps/api/src/modules/budgets/budgets.module.ts`. Agregar el import de `AccountReceivable` y su schema. El archivo debe quedar así (ajustar el import existente de ser necesario):

```typescript
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { Budget, BudgetSchema } from './schemas/budget.schema';
import {
  AccountReceivable,
  AccountReceivableSchema,
} from '../accounts-receivable/schemas/account-receivable.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Budget.name, schema: BudgetSchema },
      { name: AccountReceivable.name, schema: AccountReceivableSchema },
    ]),
  ],
  controllers: [BudgetsController],
  providers: [BudgetsService],
  exports: [BudgetsService],
})
export class BudgetsModule {}
```

- [ ] **Agregar `acceptBudget()` y `findCalendar()` al servicio**

En `apps/api/src/modules/budgets/budgets.service.ts`, reemplazar el archivo completo con:

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Budget, BudgetDocument } from './schemas/budget.schema';
import {
  AccountReceivable,
  AccountReceivableDocument,
} from '../accounts-receivable/schemas/account-receivable.schema';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { UpdateBudgetStatusDto } from './dto/update-budget-status.dto';
import { AcceptBudgetDto } from './dto/accept-budget.dto';

@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(Budget.name) private budgetModel: Model<BudgetDocument>,
    @InjectModel(AccountReceivable.name)
    private accountReceivableModel: Model<AccountReceivableDocument>,
  ) {}

  async create(createBudgetDto: CreateBudgetDto) {
    const budget = await this.budgetModel.create(createBudgetDto);
    const obj = budget.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll() {
    const budgets = await this.budgetModel.find().lean().exec();
    return budgets.map((budget) => ({ ...budget, id: budget._id }));
  }

  async findById(id: string) {
    const budget = await this.budgetModel.findOne({ _id: id }).lean().exec();
    if (!budget) {
      throw new NotFoundException(`Presupuesto con id ${id} no encontrado`);
    }
    return { ...budget, id: budget._id };
  }

  async findCalendar() {
    const budgets = await this.budgetModel
      .find({ status: 'approved', eventDate: { $exists: true, $ne: null } })
      .select('_id budgetNumber customerName eventName eventDate total abonoAmount')
      .lean()
      .exec();
    return budgets.map((b) => ({ ...b, id: b._id }));
  }

  async update(id: string, updateBudgetDto: UpdateBudgetDto) {
    const budget = await this.budgetModel
      .findOneAndUpdate({ _id: id }, updateBudgetDto, { new: true })
      .lean()
      .exec();
    if (!budget) {
      throw new NotFoundException(`Presupuesto con id ${id} no encontrado`);
    }
    return { ...budget, id: budget._id };
  }

  async updateStatus(id: string, updateBudgetStatusDto: UpdateBudgetStatusDto) {
    const budget = await this.budgetModel
      .findOneAndUpdate(
        { _id: id },
        { status: updateBudgetStatusDto.status },
        { new: true },
      )
      .lean()
      .exec();
    if (!budget) {
      throw new NotFoundException(`Presupuesto con id ${id} no encontrado`);
    }
    return { ...budget, id: budget._id };
  }

  async softDelete(id: string) {
    const budget = await this.budgetModel
      .findOneAndUpdate({ _id: id }, { status: 'expired' }, { new: true })
      .lean()
      .exec();
    if (!budget) {
      throw new NotFoundException(`Presupuesto con id ${id} no encontrado`);
    }
    return { ...budget, id: budget._id };
  }

  async acceptBudget(id: string, dto: AcceptBudgetDto) {
    const budget = await this.budgetModel.findOne({ _id: id }).lean().exec();
    if (!budget) {
      throw new NotFoundException(`Presupuesto con id ${id} no encontrado`);
    }
    if (budget.status === 'approved') {
      throw new BadRequestException('Este presupuesto ya fue aceptado.');
    }
    if (!budget.eventDate) {
      throw new BadRequestException(
        'El presupuesto no tiene fecha de evento. Agrega la fecha antes de aceptarlo.',
      );
    }
    if (dto.abonoAmount > budget.total) {
      throw new BadRequestException(
        'El abono no puede ser mayor que el total del presupuesto.',
      );
    }

    // Verificar conflicto de fecha: mismo día UTC
    const eventDay = new Date(budget.eventDate);
    const startOfDay = new Date(
      Date.UTC(
        eventDay.getUTCFullYear(),
        eventDay.getUTCMonth(),
        eventDay.getUTCDate(),
        0, 0, 0,
      ),
    );
    const endOfDay = new Date(
      Date.UTC(
        eventDay.getUTCFullYear(),
        eventDay.getUTCMonth(),
        eventDay.getUTCDate(),
        23, 59, 59,
      ),
    );
    const conflicting = await this.budgetModel
      .findOne({
        _id: { $ne: id },
        status: 'approved',
        eventDate: { $gte: startOfDay, $lte: endOfDay },
      })
      .lean()
      .exec();
    if (conflicting) {
      throw new ConflictException(
        `Ya existe un evento aceptado para esa fecha: "${conflicting.eventName}". Solo puede haber un evento por día.`,
      );
    }

    // Generar número EVT secuencial
    const lastEvt = await this.accountReceivableModel
      .findOne({ invoiceNumber: /^EVT-/ })
      .sort({ invoiceNumber: -1 })
      .lean()
      .exec();
    let nextNum = 1;
    if (lastEvt?.invoiceNumber) {
      const match = lastEvt.invoiceNumber.match(/^EVT-(\d+)$/);
      if (match) nextNum = parseInt(match[1], 10) + 1;
    }
    const evtNumber = `EVT-${String(nextNum).padStart(5, '0')}`;

    const saldo = Math.max(0, budget.total - dto.abonoAmount);
    const eventDateFormatted = new Date(budget.eventDate).toLocaleDateString(
      'es-VE',
      { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' },
    );

    // Crear cuenta por cobrar
    const ar = await this.accountReceivableModel.create({
      _id: new Types.ObjectId().toString(),
      invoiceNumber: evtNumber,
      budgetId: id,
      customerName: budget.customerName,
      amount: saldo,
      paidAmount: 0,
      dueDate: budget.eventDate,
      status: 'pending',
      description: `Saldo pendiente — ${budget.eventName} (${eventDateFormatted})`,
    });

    // Actualizar presupuesto
    const updated = await this.budgetModel
      .findOneAndUpdate(
        { _id: id },
        {
          status: 'approved',
          abonoAmount: dto.abonoAmount,
          abonoMethod: dto.abonoMethod,
          abonoReference: dto.abonoReference ?? null,
          abonoDate: new Date(),
          accountReceivableId: String(ar._id),
        },
        { new: true },
      )
      .lean()
      .exec();

    return { ...updated, id: updated!._id, evtNumber };
  }
}
```

- [ ] **Commit**

```bash
git add apps/api/src/modules/budgets/dto/accept-budget.dto.ts
git add apps/api/src/modules/budgets/budgets.service.ts
git add apps/api/src/modules/budgets/budgets.module.ts
git commit -m "feat(budgets): acceptBudget() + findCalendar() + AcceptBudgetDto"
```

---

### Task 3: Nuevos endpoints en el controller

**Files:**
- Modify: `apps/api/src/modules/budgets/budgets.controller.ts`

- [ ] **Agregar los dos endpoints al controller**

En `apps/api/src/modules/budgets/budgets.controller.ts`, agregar los imports necesarios y los dos nuevos métodos. El archivo completo queda:

```typescript
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BudgetsService } from './budgets.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { UpdateBudgetStatusDto } from './dto/update-budget-status.dto';
import { AcceptBudgetDto } from './dto/accept-budget.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRoleEnum } from '@arena/types';

@ApiTags('budgets')
@Controller('api/budgets')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get('calendar')
  @ApiOperation({ summary: 'Get approved budgets for calendar view' })
  @ApiResponse({ status: 200, description: 'Calendar events retrieved' })
  async findCalendar() {
    return this.budgetsService.findCalendar();
  }

  @Get()
  @ApiOperation({ summary: 'List all budgets' })
  @ApiResponse({ status: 200, description: 'Budgets retrieved successfully' })
  async findAll() {
    return this.budgetsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get budget by ID' })
  @ApiResponse({ status: 200, description: 'Budget retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Budget not found' })
  async findById(@Param('id') id: string) {
    return this.budgetsService.findById(id);
  }

  @Post()
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Create new budget (ADMIN, MANAGER)' })
  @ApiResponse({ status: 201, description: 'Budget created successfully' })
  async create(@Body() createBudgetDto: CreateBudgetDto) {
    return this.budgetsService.create(createBudgetDto);
  }

  @Post(':id/accept')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Accept budget with deposit (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Budget accepted, EVT account created' })
  @ApiResponse({ status: 400, description: 'Invalid data or missing eventDate' })
  @ApiResponse({ status: 404, description: 'Budget not found' })
  @ApiResponse({ status: 409, description: 'Another event already accepted on that date' })
  async accept(@Param('id') id: string, @Body() dto: AcceptBudgetDto) {
    return this.budgetsService.acceptBudget(id, dto);
  }

  @Patch(':id')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Update budget (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Budget updated successfully' })
  @ApiResponse({ status: 404, description: 'Budget not found' })
  async update(@Param('id') id: string, @Body() updateBudgetDto: UpdateBudgetDto) {
    return this.budgetsService.update(id, updateBudgetDto);
  }

  @Patch(':id/status')
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Update budget status (ADMIN, MANAGER)' })
  @ApiResponse({ status: 200, description: 'Status updated successfully' })
  async updateStatus(
    @Param('id') id: string,
    @Body() updateBudgetStatusDto: UpdateBudgetStatusDto,
  ) {
    return this.budgetsService.updateStatus(id, updateBudgetStatusDto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(UserRoleEnum.ADMIN, UserRoleEnum.MANAGER)
  @ApiOperation({ summary: 'Soft delete budget (ADMIN, MANAGER)' })
  @ApiResponse({ status: 204, description: 'Budget deleted successfully' })
  async softDelete(@Param('id') id: string) {
    await this.budgetsService.softDelete(id);
  }
}
```

- [ ] **Build y deploy del backend**

```bash
cd apps/api
PowerShell -Command "..\..\node_modules\.bin\nest build"
```

Verificar que no haya errores de TypeScript. Luego empacar y deployar:

```bash
cd ../..
tar -czf /tmp/arena-api-dist.tar.gz -C apps/api dist
scp /tmp/arena-api-dist.tar.gz root@147.93.183.76:/tmp/
ssh root@147.93.183.76 "cd /var/www/arena-api && tar -xzf /tmp/arena-api-dist.tar.gz && pm2 restart arena-api"
```

Verificar que arrancó sin errores:

```bash
ssh root@147.93.183.76 "pm2 logs arena-api --lines 10 --nostream 2>&1 | tail -5"
```

Esperado: logs de Nest arrancando, sin `ERROR`.

- [ ] **Commit**

```bash
git add apps/api/src/modules/budgets/budgets.controller.ts
git commit -m "feat(budgets): endpoints POST /accept y GET /calendar"
```

---

### Task 4: Tipos y hooks del frontend

**Files:**
- Modify: `src/modelTypes/budget.ts`
- Modify: `src/hooks/useBudgets.ts`

- [ ] **Extender el tipo `Budget`**

En `src/modelTypes/budget.ts`, agregar los campos de abono al final de la interfaz `Budget` (antes del cierre `}`):

```typescript
  // Campos de aceptación con abono
  abonoAmount?: number;
  abonoMethod?: string;
  abonoReference?: string;
  abonoDate?: Date | string;
  accountReceivableId?: string;
```

- [ ] **Crear tipo `CalendarEvent` y agregar hooks**

En `src/modelTypes/budget.ts`, agregar al final del archivo:

```typescript
export interface CalendarEvent {
  id: string;
  budgetNumber: string;
  customerName: string;
  eventName: string;
  eventDate: string | Date;
  total: number;
  abonoAmount?: number;
}

export interface AcceptBudgetPayload {
  abonoAmount: number;
  abonoMethod: string;
  abonoReference?: string;
}
```

- [ ] **Agregar `useAcceptBudget` y `useBudgetsCalendar` al hook**

En `src/hooks/useBudgets.ts`, agregar al final del archivo:

```typescript
import { CalendarEvent, AcceptBudgetPayload } from '@/modelTypes/budget';

export const calendarKeys = {
  all: ['budgets-calendar'] as const,
};

export function useBudgetsCalendar() {
  return useQuery({
    queryKey: calendarKeys.all,
    queryFn: () => api.get<CalendarEvent[]>('/api/budgets/calendar'),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAcceptBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AcceptBudgetPayload }) =>
      api.post<Budget & { evtNumber: string }>(`/api/budgets/${id}/accept`, data),
    onSuccess: (_, { id }) => {
      qc.invalidateQueries({ queryKey: budgetKeys.lists() });
      qc.invalidateQueries({ queryKey: budgetKeys.detail(id) });
      qc.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}
```

- [ ] **Commit**

```bash
git add src/modelTypes/budget.ts src/hooks/useBudgets.ts
git commit -m "feat(budgets): tipos CalendarEvent + AcceptBudgetPayload + hooks frontend"
```

---

### Task 5: Modal de aceptación con abono

**Files:**
- Create: `src/features/budgets/AcceptBudgetModal.tsx`

- [ ] **Crear el modal completo**

Crear `src/features/budgets/AcceptBudgetModal.tsx`:

```typescript
'use client';
import { useState } from 'react';
import { Budget } from '@/modelTypes/budget';
import { useAcceptBudget } from '@/hooks/useBudgets';
import { useToast } from '@/components/hooks/useToast';
import { Button } from '@/components/shared/button/Button';
import { XIcon, CheckCircle2Icon } from 'lucide-react';

const METODOS = [
  { value: 'CASH_USD', label: 'Efectivo USD' },
  { value: 'CASH_BS', label: 'Efectivo Bs' },
  { value: 'CARD', label: 'Punto de Venta' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'PAGO_MOVIL', label: 'Pago Móvil' },
];

interface Props {
  budget: Budget;
  onClose: () => void;
}

export default function AcceptBudgetModal({ budget, onClose }: Props) {
  const [abonoAmount, setAbonoAmount] = useState('');
  const [abonoMethod, setAbonoMethod] = useState('CASH_USD');
  const [abonoReference, setAbonoReference] = useState('');
  const acceptBudget = useAcceptBudget();
  const toast = useToast();

  const abono = parseFloat(abonoAmount) || 0;
  const saldo = Math.max(0, budget.total - abono);
  const isValid = abono >= 0 && abono <= budget.total && abonoMethod;

  const handleSubmit = async () => {
    if (!isValid) return;
    try {
      const result = await acceptBudget.mutateAsync({
        id: budget.id,
        data: {
          abonoAmount: abono,
          abonoMethod,
          abonoReference: abonoReference || undefined,
        },
      });
      toast.success({
        title: 'Evento aceptado',
        description: `Cuenta por cobrar ${result.evtNumber} creada. Saldo pendiente: $${saldo.toFixed(2)}`,
      });
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Error al aceptar el presupuesto';
      toast.error({ title: 'Error', description: msg });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-md border border-line">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-line">
          <div className="flex items-center gap-2">
            <CheckCircle2Icon className="h-5 w-5 text-ok" />
            <h2 className="font-semibold text-content text-lg">Marcar como Aceptado</h2>
          </div>
          <button onClick={onClose} className="text-dim hover:text-content transition-colors">
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Referencia al presupuesto */}
          <div className="bg-elevated/50 rounded-xl p-3 text-sm">
            <p className="font-medium text-content">{budget.eventName}</p>
            <p className="text-dim">{budget.customerName}</p>
            <p className="text-dim">
              {budget.eventDate
                ? new Date(budget.eventDate).toLocaleDateString('es-VE', {
                    day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC',
                  })
                : '—'}
            </p>
          </div>

          {/* Monto del abono */}
          <div>
            <label className="block text-sm font-medium text-content mb-1">
              Monto del abono (USD)
            </label>
            <input
              type="number"
              min="0"
              max={budget.total}
              step="0.01"
              value={abonoAmount}
              onChange={(e) => setAbonoAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
            {abono > budget.total && (
              <p className="text-danger text-xs mt-1">El abono no puede superar el total.</p>
            )}
          </div>

          {/* Método de pago */}
          <div>
            <label className="block text-sm font-medium text-content mb-1">
              Método de pago del abono
            </label>
            <select
              value={abonoMethod}
              onChange={(e) => setAbonoMethod(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              {METODOS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>

          {/* Referencia */}
          <div>
            <label className="block text-sm font-medium text-content mb-1">
              Referencia <span className="text-dim">(opcional)</span>
            </label>
            <input
              type="text"
              value={abonoReference}
              onChange={(e) => setAbonoReference(e.target.value)}
              placeholder="Número de transacción, voucher..."
              className="w-full px-3 py-2 rounded-xl border border-line bg-surface text-content focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>

          {/* Resumen */}
          <div className="bg-ok/10 border border-ok/20 rounded-xl p-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-dim">Total presupuesto</span>
              <span className="font-medium text-content">${budget.total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-dim">Abono</span>
              <span className="font-medium text-ok">- ${abono.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-ok/20 pt-1">
              <span className="font-semibold text-content">Saldo pendiente (EVT)</span>
              <span className="font-bold text-content">${saldo.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-5 border-t border-line">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            className="flex-1 bg-ok hover:bg-ok/90 text-white"
            onClick={handleSubmit}
            disabled={!isValid || acceptBudget.isPending}
          >
            {acceptBudget.isPending ? 'Procesando...' : 'Confirmar'}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Commit**

```bash
git add src/features/budgets/AcceptBudgetModal.tsx
git commit -m "feat(budgets): AcceptBudgetModal con resumen abono/saldo"
```

---

### Task 6: Componente calendario mensual

**Files:**
- Create: `src/features/budgets/EventCalendar.tsx`

- [ ] **Crear el componente de calendario**

Crear `src/features/budgets/EventCalendar.tsx`:

```typescript
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CalendarEvent } from '@/modelTypes/budget';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';

interface Props {
  events: CalendarEvent[];
}

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function EventCalendar({ events }: Props) {
  const router = useRouter();
  const [current, setCurrent] = useState(new Date());

  const monthStart = startOfMonth(current);
  const monthEnd = endOfMonth(current);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: calStart, end: calEnd });

  const getEventsForDay = (day: Date) =>
    events.filter((e) => isSameDay(new Date(e.eventDate), day));

  return (
    <div className="bg-surface rounded-2xl border border-line overflow-hidden">
      {/* Header con navegación */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-line">
        <button
          onClick={() => setCurrent(subMonths(current, 1))}
          className="p-2 rounded-xl hover:bg-elevated transition-colors text-dim hover:text-content"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="font-semibold text-content text-lg capitalize">
          {format(current, 'MMMM yyyy', { locale: es })}
        </h2>
        <button
          onClick={() => setCurrent(addMonths(current, 1))}
          className="p-2 rounded-xl hover:bg-elevated transition-colors text-dim hover:text-content"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Días de la semana */}
      <div className="grid grid-cols-7 border-b border-line">
        {DAYS.map((d) => (
          <div key={d} className="py-2 text-center text-xs font-medium text-dim uppercase tracking-wide">
            {d}
          </div>
        ))}
      </div>

      {/* Grid de días */}
      <div className="grid grid-cols-7">
        {days.map((day, idx) => {
          const dayEvents = getEventsForDay(day);
          const isCurrentMonth = isSameMonth(day, current);
          const isToday = isSameDay(day, new Date());

          return (
            <div
              key={idx}
              className={`min-h-[90px] p-1.5 border-b border-r border-line/50 ${
                !isCurrentMonth ? 'bg-elevated/20' : ''
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-7 h-7 text-sm rounded-full mb-1 ${
                  isToday
                    ? 'bg-brand text-white font-bold'
                    : isCurrentMonth
                    ? 'text-content'
                    : 'text-dim'
                }`}
              >
                {format(day, 'd')}
              </span>

              {dayEvents.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => router.push(PRIVATE_ROUTES.BUDGETS_DETAILS(ev.id))}
                  className="w-full text-left mb-1 px-2 py-1 rounded-lg bg-ok/15 border border-ok/30 hover:bg-ok/25 transition-colors group"
                >
                  <p className="text-xs font-medium text-ok truncate leading-tight">
                    {ev.eventName}
                  </p>
                  <p className="text-[10px] text-ok/70 truncate">{ev.customerName}</p>
                  <div className="flex justify-between text-[10px] text-ok/70 mt-0.5">
                    <span>${ev.total.toFixed(0)}</span>
                    {ev.abonoAmount ? <span>Abono: ${ev.abonoAmount.toFixed(0)}</span> : null}
                  </div>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Instalar locale de date-fns para español** (si no está)

Verificar que `date-fns/locale` tenga `es`. Ejecutar en la raíz:

```bash
node -e "require('date-fns/locale/es'); console.log('OK')"
```

Si falla, actualizar date-fns: `pnpm add date-fns@latest` (ya está en el proyecto, solo confirmar que el locale existe).

- [ ] **Commit**

```bash
git add src/features/budgets/EventCalendar.tsx
git commit -m "feat(budgets): componente EventCalendar mensual con date-fns + Tailwind"
```

---

### Task 7: Integrar en la página de presupuestos (tabs + modal)

**Files:**
- Modify: `src/app/private/budgets/page.tsx`

- [ ] **Leer el archivo actual**

```bash
cat src/app/private/budgets/page.tsx
```

- [ ] **Agregar las tabs, el modal y el botón "Marcar Aceptado"**

La página de presupuestos necesita:
1. Estado `activeTab: 'list' | 'calendar'`
2. Import de `EventCalendar`, `AcceptBudgetModal`, `useBudgetsCalendar`
3. Tab switcher: `[Lista] [Calendario]`
4. En la vista lista: botón "Marcar Aceptado" en cada tarjeta de presupuesto con `status !== 'approved'` y `eventDate` definido
5. En la vista calendario: renderizar `<EventCalendar events={calendarData} />`

Agregar al inicio de la función del componente (después de los hooks existentes):

```typescript
const [activeTab, setActiveTab] = useState<'list' | 'calendar'>('list');
const [acceptingBudget, setAcceptingBudget] = useState<Budget | null>(null);
const { data: calendarEvents = [] } = useBudgetsCalendar();
```

Agregar imports al inicio del archivo:

```typescript
import { useState } from 'react'; // ya debe existir, agregar si falta
import EventCalendar from '@/features/budgets/EventCalendar';
import AcceptBudgetModal from '@/features/budgets/AcceptBudgetModal';
import { useBudgetsCalendar } from '@/hooks/useBudgets';
import { CalendarDaysIcon, ListIcon } from 'lucide-react';
```

Agregar tab switcher en el header (después del botón "Nuevo Presupuesto"):

```tsx
{/* Tab switcher */}
<div className="flex items-center bg-elevated rounded-xl p-1 gap-1">
  <button
    onClick={() => setActiveTab('list')}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      activeTab === 'list'
        ? 'bg-surface text-content shadow-sm'
        : 'text-dim hover:text-content'
    }`}
  >
    <ListIcon className="h-4 w-4" />
    Lista
  </button>
  <button
    onClick={() => setActiveTab('calendar')}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      activeTab === 'calendar'
        ? 'bg-surface text-content shadow-sm'
        : 'text-dim hover:text-content'
    }`}
  >
    <CalendarDaysIcon className="h-4 w-4" />
    Calendario
  </button>
</div>
```

En la sección donde se renderizan las tarjetas de presupuesto, envolver con condicional y agregar contenido del calendario:

```tsx
{activeTab === 'list' ? (
  /* ... contenido actual de la lista ... */
  /* En cada tarjeta, agregar el botón: */
  {budget.status !== 'approved' && budget.eventDate && (
    <button
      onClick={(e) => { e.stopPropagation(); setAcceptingBudget(budget); }}
      className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-ok/10 text-ok hover:bg-ok/20 transition-colors border border-ok/20"
    >
      <CheckCircle2Icon className="h-3.5 w-3.5" />
      Aceptar
    </button>
  )}
) : (
  <EventCalendar events={calendarEvents} />
)}

{/* Modal */}
{acceptingBudget && (
  <AcceptBudgetModal
    budget={acceptingBudget}
    onClose={() => setAcceptingBudget(null)}
  />
)}
```

Agregar `CheckCircle2Icon` al import de lucide-react.

- [ ] **Commit**

```bash
git add src/app/private/budgets/page.tsx
git commit -m "feat(budgets): tabs Lista/Calendario + botón Aceptar + AcceptBudgetModal"
```

---

### Task 8: Ruta del calendario standalone + sidebar

**Files:**
- Create: `src/app/private/calendario/page.tsx`
- Modify: `src/shared/constantsRoutes/routes.ts`
- Modify: `src/components/sidebar/Sidebar.tsx`

- [ ] **Agregar ruta CALENDARIO a routes.ts**

En `src/shared/constantsRoutes/routes.ts`, dentro del objeto `PRIVATE_ROUTES`, agregar después de `BUDGETS_EDIT`:

```typescript
  CALENDARIO: '/private/calendario',
```

- [ ] **Crear página standalone del calendario**

Crear `src/app/private/calendario/page.tsx`:

```typescript
'use client';
import { CalendarDaysIcon } from 'lucide-react';
import EventCalendar from '@/features/budgets/EventCalendar';
import { useBudgetsCalendar } from '@/hooks/useBudgets';

export default function CalendarioPage() {
  const { data: events = [], isLoading } = useBudgetsCalendar();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-brand/10">
          <CalendarDaysIcon className="h-6 w-6 text-brand" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-content">Calendario de Eventos</h1>
          <p className="text-sm text-dim">Eventos con presupuesto aceptado</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
        </div>
      ) : (
        <EventCalendar events={events} />
      )}
    </div>
  );
}
```

- [ ] **Agregar item al sidebar**

En `src/components/sidebar/Sidebar.tsx`, agregar en el array `menuItems` después del item de "Presupuestos":

```typescript
  {
    label: 'Calendario',
    path: PRIVATE_ROUTES.CALENDARIO,
    icon: <FiCalendar size={20} />,
  },
```

`FiCalendar` ya está importado en el sidebar (se usa en Nóminas).

- [ ] **Verificar permisos del sidebar**

Buscar en `Sidebar.tsx` si existe un filtro `hasPermission` o similar que restrinja rutas por rol. Si existe, agregar `PRIVATE_ROUTES.CALENDARIO` al mismo set de roles que `PRIVATE_ROUTES.BUDGETS` (ADMIN, MANAGER).

- [ ] **Commit**

```bash
git add src/app/private/calendario/page.tsx
git add src/shared/constantsRoutes/routes.ts
git add src/components/sidebar/Sidebar.tsx
git commit -m "feat(budgets): página /calendario standalone + item en sidebar"
```

---

### Task 9: Build y deploy frontend

- [ ] **Verificar build local**

```bash
pnpm run build 2>&1 | tail -20
```

Esperado: sin errores TypeScript. Warnings de ESLint son aceptables.

- [ ] **Deploy al VPS**

```bash
git push vps main
```

Monitorear el deploy:

```bash
ssh root@147.93.183.76 "tail -20 /var/log/arena-web-deploy.log"
```

Esperado: `=== deploy ok ===` al final.

- [ ] **Smoke test**

1. Ir a `https://app.arenarestobar.com/private/budgets`
2. Verificar que aparecen las tabs Lista / Calendario
3. Abrir un presupuesto con `status: sent` y `eventDate` definido → aparece botón "Aceptar"
4. Hacer clic → abre `AcceptBudgetModal`
5. Ingresar abono → confirmar → toast de éxito con número EVT
6. Ir a `https://app.arenarestobar.com/private/calendario` → aparece en el sidebar → evento visible en el mes correcto
7. Hacer clic en el evento del calendario → redirige al detalle del presupuesto
8. Intentar aceptar otro presupuesto en la misma fecha → error 409 con nombre del evento en conflicto

- [ ] **Commit final si hubo ajustes menores**

```bash
git add -A
git commit -m "fix(budgets): ajustes post-deploy calendario de eventos"
git push vps main
```
