# Kitchen Inventory — Diseño

**Fecha:** 2026-05-17  
**Estado:** Aprobado, pendiente implementación

---

## Objetivo

Dar a la persona de cocina (rol `KITCHEN`) control del inventario de insumos: cuánto entró al almacén, cuánto se sacó para el servicio, cuánto se consumió según las ventas, y cuánto sobró o se perdió (merma).

---

## Decisiones de diseño

| Pregunta | Decisión |
|---|---|
| Enfoque | A+C: inventario inicial al abrir + conteo físico al cerrar |
| Quién lo usa | Rol `KITCHEN` (ya existe en el sistema) |
| Turnos | Sin turnos fijos — abrir/cerrar cuando sea necesario |
| Alertas | Visual en pantalla cuando stock < 5 unidades |
| Umbral alerta | Fijo: 5 unidades para todos los insumos |
| Catálogo de insumos | Productos existentes con `isForInventory: true` |
| Porciones de carne | Por unidad con peso aproximado (no por kg) |
| Almacén | Un almacén maestro. Cocina "saca" al abrir servicio |
| Sobrante | Al cerrar, el sobrante se devuelve automáticamente al almacén |

---

## Arquitectura

### Dos niveles

```
ALMACÉN (kitchen_warehouse)
    ↓ al abrir servicio — descuenta del almacén
COCINA (kitchen_sessions.initialStock)
    ↓ consumo calculado automáticamente de órdenes del día
CIERRE (kitchen_sessions.physicalCount)
    ↓ sobrante vuelve al almacén
```

### Catálogo de insumos

Se reutiliza la colección `products` existente. Se agrega el campo:

```typescript
isForInventory?: boolean  // default: false
```

Esto permite marcar cualquier producto (incluso los que tienen `isForSale: false`) como insumo trackeable. El filtro del almacén es `{ isForInventory: true }`.

Ejemplos:
- Pan hamburguesa → `isForSale: false, isForInventory: true`
- Pan perro caliente → `isForSale: false, isForInventory: true`
- Porción hamburguesa (~150g) → `isForSale: false, isForInventory: true`
- Porción parrilla → `isForSale: false, isForInventory: true`
- La Brava (menú) → `isForSale: true, isForInventory: false`

---

## Modelo de datos

### `kitchen_warehouse` (nueva colección)

Stock maestro del almacén. Una entrada por producto trackeable.

```typescript
{
  _id: string
  productId: string        // ref a products._id
  productName: string      // desnormalizado para queries rápidas
  unit: string             // "und", "kg", "rac" — del campo presentation del producto
  stock: number            // cantidad actual en almacén
  updatedAt: Date
  updatedBy: string        // userId del admin que lo modificó
}
```

### `kitchen_sessions` (nueva colección)

Cada sesión de servicio de cocina.

```typescript
{
  _id: string
  openedAt: Date
  openedBy: string         // userId del rol KITCHEN
  closedAt?: Date
  closedBy?: string

  initialStock: Array<{
    productId: string
    productName: string
    quantity: number       // cuánto se sacó del almacén al abrir
  }>

  midSessionPulls: Array<{    // jaladas extra durante el servicio
    productId: string
    quantity: number
    at: Date
  }>

  physicalCount?: Array<{     // conteo al cierre
    productId: string
    quantity: number
  }>

  // Calculados al cerrar:
  consumption?: Array<{       // de órdenes del día
    productId: string
    quantity: number
  }>

  waste?: Array<{             // merma = (inicial + pulls) - consumo - conteoFísico
    productId: string
    expected: number
    actual: number
    difference: number
  }>
}
```

---

## Cálculo del consumo

Al consultar el stock en vivo o al cerrar, el backend:

1. Lee todas las órdenes del día con `station: KITCHEN` y `status` en `[IN_PROGRESS, DELIVERED, PAID]`
2. Para cada ítem vendido, busca el producto y su array `ingredients`
3. Multiplica `ingredient.quantity * itemQty` por cada ingrediente
4. Acumula por `productId`
5. Filtra solo los que tienen `isForInventory: true`

**Stock disponible** = `initialStock + midSessionPulls - consumoCalculado`

---

## Flujo de pantallas (APK)

### Pantalla 1 — Sin sesión activa

- Lista de insumos del almacén (`isForInventory: true`) con stock actual
- Campos editables para ingresar cuánto sacar para el servicio
- Botón **"Abrir servicio"** → crea `kitchen_session`, descuenta del almacén

### Pantalla 2 — En servicio

- Dashboard en tiempo real: stock inicial, consumido (calculado de órdenes), restante
- Alerta roja cuando `restante < 5`
- Botón **"Pedir al almacén"** → abre modal para jalas extra (`midSessionPulls`)
- Botón **"Cerrar turno"** → navega a pantalla de cierre

### Pantalla 3 — Cierre

- Tabla: columnas Insumo | Sistema (esperado) | Conteo físico (editable) | Diferencia
- Diferencia en rojo si hay merma
- Botón **"Cerrar y guardar"** → guarda `physicalCount`, calcula `waste`, devuelve sobrante al almacén

### Pantalla 4 — Almacén (solo admin/manager desde web POS o APK)

- Lista de todos los insumos con su stock
- Botón editar para ajustar manualmente el almacén (recepción de mercancía)
- Botón **"+ Agregar insumo"** → busca un producto existente y lo marca con `isForInventory: true`

---

## Endpoints backend (NestJS)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/kitchen/warehouse` | Stock actual del almacén |
| PATCH | `/api/kitchen/warehouse/:productId` | Ajustar stock (admin) |
| GET | `/api/kitchen/sessions/active` | Sesión activa actual |
| GET | `/api/kitchen/sessions/active/stock` | Stock live con consumo calculado |
| POST | `/api/kitchen/sessions` | Abrir sesión (pull del almacén) |
| POST | `/api/kitchen/sessions/active/pull` | Jalada extra mid-session |
| POST | `/api/kitchen/sessions/active/close` | Cerrar con conteo físico |
| GET | `/api/kitchen/sessions` | Historial de sesiones |

---

## Cambios al sistema existente

1. **`products` schema/DTO**: agregar campo `isForInventory?: boolean` (default `false`)
2. **Formulario de productos (web POS)**: agregar toggle `isForInventory` — visible en la sección de configuración del producto
3. **Nuevo módulo NestJS**: `kitchen/` con controller, service, 2 schemas
4. **Nueva pantalla APK**: `KitchenScreen.tsx` (el rol ya está en `AppNavigator.tsx`)

---

## Lo que NO hace (fuera de alcance)

- No integra con proveedores ni órdenes de compra
- No gestiona múltiples almacenes
- No calcula costos ($) — solo unidades
- No hace alertas push/WhatsApp (solo visual en pantalla)
- No modifica el flujo de órdenes existente

---

## Productos pendientes de definir fórmula (top 30)

Antes de la implementación, agregar fórmulas a:
- **Promo Contigo** — definir qué incluye
- **Promo Especial** — definir qué incluye  
- **Carpaccio + Focaccia** — verificar nombre exacto en catálogo
