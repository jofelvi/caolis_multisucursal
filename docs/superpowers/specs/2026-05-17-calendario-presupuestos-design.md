# Spec: Calendario de Eventos + Aceptación de Presupuestos

**Fecha:** 2026-05-17
**Estado:** Aprobado para implementación

---

## Contexto

El restaurante maneja presupuestos para eventos privados (tobos, cenas, fiestas). Cuando un cliente da un abono, se debe marcar el presupuesto como aceptado, crear una cuenta por cobrar por el saldo restante con nomenclatura `EVT-XXXXX`, y el evento debe aparecer en un calendario para gestionar la agenda. No se pueden aceptar dos eventos el mismo día.

---

## Flujo de negocio

```
Presupuesto creado (draft)
  → enviado al cliente (sent)
  → cliente da abono → usuario hace clic "Marcar Aceptado"
  → modal: ingresa monto abono + método + referencia
  → backend: verifica que no haya otro evento aceptado ese día
  → crea AccountReceivable EVT-XXXXX (saldo = total − abono, vence en eventDate)
  → Budget → status: 'approved', guarda datos del abono
  → evento aparece en calendario
```

---

## Modelo de datos

### Budget — campos nuevos

```typescript
abonoAmount:         number    // monto del abono recibido
abonoMethod:         string    // CASH_USD | CASH_BS | CARD | TRANSFER | PAGO_MOVIL
abonoReference:      string?   // referencia del pago (opcional)
abonoDate:           Date      // fecha en que se recibió el abono
accountReceivableId: string?   // ID de la cuenta EVT creada
```

El campo `status: 'approved'` ya existe en el enum — se reutiliza sin cambios.

### AccountReceivable — campo nuevo

```typescript
budgetId: string?   // referencia al presupuesto de evento
```

La cuenta EVT tendrá:
- `invoiceNumber`: `EVT-00001` (secuencial, busca el máximo existente + 1)
- `amount`: `budget.total − abonoAmount`
- `dueDate`: `budget.eventDate` (debe estar pagado antes del evento)
- `description`: `Saldo pendiente — {eventName} ({eventDate formateada})`
- `customerName`: nombre del cliente del presupuesto
- `budgetId`: ID del presupuesto

---

## API — cambios en el backend

### Nuevo endpoint: `POST /api/budgets/:id/accept`

**Body:**
```typescript
{
  abonoAmount:    number
  abonoMethod:    string
  abonoReference: string?
}
```

**Lógica:**
1. Cargar el presupuesto — lanzar 404 si no existe
2. Verificar que `status !== 'approved'` — lanzar 400 si ya está aceptado
3. Verificar que tenga `eventDate` — lanzar 400 si no tiene fecha de evento
4. Buscar otro presupuesto con `status: 'approved'` y misma `eventDate` — lanzar 409 con mensaje claro si existe conflicto
5. Generar número EVT: buscar el máximo `invoiceNumber` que empiece con `EVT-` en `accountReceivables`, incrementar
6. Crear `AccountReceivable` con los datos del evento
7. Actualizar `Budget`: `status: 'approved'`, `abonoAmount`, `abonoMethod`, `abonoReference`, `abonoDate: new Date()`, `accountReceivableId`
8. Retornar el budget actualizado

**Respuestas de error:**
- `400` — presupuesto ya aceptado
- `400` — presupuesto sin fecha de evento (no se puede calendarizar)
- `409` — ya existe un evento aceptado en esa fecha (incluir nombre del evento en conflicto)

### Nuevo endpoint: `GET /api/budgets/calendar`

Retorna presupuestos con `status: 'approved'` y `eventDate` definido.
Campos mínimos: `_id`, `eventName`, `eventDate`, `customerName`, `total`, `abonoAmount`, `budgetNumber`.

### Archivo `AcceptBudgetDto`

```typescript
export class AcceptBudgetDto {
  @IsNumber()
  abonoAmount: number;

  @IsString()
  abonoMethod: string;

  @IsOptional()
  @IsString()
  abonoReference?: string;
}
```

---

## Frontend — pantallas

### 1. Botón "Marcar como Aceptado" en detalle del presupuesto

- Visible solo cuando `status === 'sent'` o `status === 'draft'`
- Color verde, ícono `CheckCircle`
- Abre un modal

### 2. Modal de aceptación

Campos:
- **Monto del abono** (número, requerido) — muestra el total del presupuesto como referencia
- **Método de pago** (select: Efectivo USD | Efectivo Bs | Tarjeta | Transferencia | Pago Móvil)
- **Referencia** (texto, opcional)
- Cálculo automático visible: `Total: $X — Abono: $Y — Saldo pendiente: $Z`

Al confirmar:
- Llama `POST /api/budgets/:id/accept`
- Si `409`: muestra alerta con el nombre del evento en conflicto — no cierra el modal
- Si éxito: cierra modal, invalida queries, muestra toast "Evento aceptado — cuenta EVT-XXXXX creada"

### 3. Página de Presupuestos — pestaña Calendario

Nueva pestaña junto al listado actual: `[Lista] [Calendario]`

Vista de calendario mensual (grid Tailwind + date-fns, sin librería nueva):
- Encabezado con mes/año + botones `← →` para navegar
- Grid 7 columnas (lun-dom)
- Cada día muestra eventos aceptados como tarjeta pequeña con:
  - Nombre del evento (truncado)
  - Cliente
  - Total y abono
- Click en tarjeta → navega a `/private/budgets/{id}/details`

### 4. Nueva página `/private/calendario` en el sidebar

Misma vista de calendario pero standalone, accesible desde el menú lateral.
- Título "Calendario de Eventos"
- Ícono `CalendarDays` (lucide-react, ya instalado)
- Roles: ADMIN, MANAGER (mismos que presupuestos)

### 5. Badge de status actualizado

El badge `approved` existente (CheckCircle verde) se mantiene pero se añade debajo del badge en el detalle:
- Línea: `Abono: $X por {método} — {fecha}`
- Enlace a la cuenta EVT: `Ver cuenta por cobrar EVT-XXXXX`

---

## Archivos a modificar / crear

### Backend
| Archivo | Acción |
|---------|--------|
| `apps/api/src/modules/budgets/schemas/budget.schema.ts` | Agregar 5 campos nuevos |
| `apps/api/src/modules/budgets/dto/accept-budget.dto.ts` | CREAR — AcceptBudgetDto |
| `apps/api/src/modules/budgets/budgets.service.ts` | Agregar `acceptBudget()` + `findCalendar()` |
| `apps/api/src/modules/budgets/budgets.controller.ts` | Agregar 2 endpoints nuevos |
| `apps/api/src/modules/accounts-receivable/schemas/account-receivable.schema.ts` | Agregar `budgetId` |

### Frontend
| Archivo | Acción |
|---------|--------|
| `src/modelTypes/budget.ts` | Agregar campos de abono al tipo |
| `src/hooks/useBudgets.ts` | Agregar `useAcceptBudget()` + `useBudgetsCalendar()` |
| `src/features/budgets/AcceptBudgetModal.tsx` | CREAR — modal de aceptación |
| `src/features/budgets/EventCalendar.tsx` | CREAR — componente calendario mensual |
| `src/app/private/budgets/page.tsx` | Agregar tab Lista/Calendario |
| `src/app/private/calendario/page.tsx` | CREAR — página standalone del calendario |
| `src/shared/constantsRoutes/routes.ts` | Agregar `CALENDARIO` route |
| `src/components/sidebar/Sidebar.tsx` | Agregar item "Calendario de Eventos" |

---

## Restricciones

- El calendario se construye con `date-fns` + Tailwind — sin agregar nuevas dependencias
- Un día solo puede tener UN evento con `status: 'approved'` — el backend rechaza con 409
- Si el presupuesto no tiene `eventDate`, el botón "Marcar Aceptado" muestra tooltip explicativo y no abre el modal
- El `abonoAmount` no puede ser mayor que el `total` del presupuesto (validación en modal)
- El número EVT es global y secuencial — no puede haber duplicados

---

## Verificación

1. Crear presupuesto con fecha → botón "Marcar Aceptado" aparece
2. Ingresar abono → cuenta EVT creada con saldo correcto
3. Evento aparece en calendario en su fecha
4. Intentar aceptar segundo presupuesto en misma fecha → error 409 con nombre del conflicto
5. Presupuesto sin fecha → botón deshabilitado con tooltip
6. Cuenta EVT aparece en módulo de Cuentas por Cobrar con `budgetId` correcto
7. Click en evento del calendario → redirige al detalle del presupuesto
8. Calendario standalone accesible desde sidebar
