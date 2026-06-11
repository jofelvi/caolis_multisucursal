# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Arena Restobar (antes OdinSystem/Caolis) es un sistema POS para restaurante. **Proyecto en migracion activa de Firebase a backend propio NestJS + MongoDB en VPS**. El monorepo contiene 4 apps:

| App | Ruta | Stack | Estado |
|-----|------|-------|--------|
| **Web POS** | `src/` (raiz) | Next.js 15 + Firebase (leyendo) + NestJS (escribiendo en nuevas features) | Legacy, migracion en curso |
| **API NestJS** | `apps/api/` | NestJS 10 + Mongoose + MongoDB + WebSockets | **Produccion** en `arena-api.odincodex.com` |
| **Mobile App** | `mobile/` | React Native (Expo 54) + NestJS (migrado) + Zustand | **Migrada** a NestJS |
| **Print Service** | `print-service/` | Node.js + Express + ESC/POS | Local, escucha WS de NestJS |

---

## Backend NestJS (`apps/api/`) — Produccion

### Infraestructura

| Campo | Valor |
|-------|-------|
| VPS IP | `147.93.183.76` (Ubuntu 24.04, 6 cores, 12GB RAM) |
| Dominio API | `https://arena-api.odincodex.com` |
| Proceso | PM2 (`arena-api`) en `/var/www/arena-api/` |
| MongoDB | Instancia local en VPS (`mongodb://127.0.0.1:27017/arena`) — **DB se llama `arena`**, NO `arena-restobar` |
| WebSocket namespaces | `/print` (cola impresion), `/pos` (eventos POS) |

### Deploy workflow (manual, sin CI/CD)

```bash
# 1. Build local
cd apps/api && pnpm build

# 2. Empacar dist
tar -czf /tmp/arena-api-dist.tar.gz dist

# 3. Subir al VPS
scp /tmp/arena-api-dist.tar.gz root@147.93.183.76:/tmp/

# 4. Descomprimir + reiniciar
ssh root@147.93.183.76 "cd /var/www/arena-api && tar -xzf /tmp/arena-api-dist.tar.gz && pm2 restart arena-api"

# 5. Verificar logs
ssh root@147.93.183.76 "pm2 logs arena-api --lines 30 --nostream"
```

### Estructura del backend

```
apps/api/src/
├── main.ts                          # ValidationPipe global (whitelist:true, transform:true)
├── modules/
│   ├── orders/                      # Ordenes (POST /api/orders, PATCH /:id, etc.)
│   ├── products/
│   ├── categories/
│   ├── customers/
│   ├── users/                       # Staff del POS (admin, manager, cashier, waiter)
│   ├── tables/
│   ├── invoices/
│   ├── payments/
│   ├── attendance/
│   ├── cash-register/               # Sessions + events
│   ├── print-queue/                 # POST /api/print-queue (emite WS 'print:new-job')
│   ├── print-logs/                  # Log de intentos de impresion
│   ├── chats/
│   ├── account-receivables/         # Creditos/pagos pendientes
│   ├── websockets/gateways/         # PrintGateway, PosGateway (socket.io)
│   └── auth/
└── common/                          # Filters, interceptors, decoradores
```

### Patron de validacion DTOs

Global `ValidationPipe` con `whitelist: true` elimina silenciosamente campos NO declarados en el DTO. Consecuencia: **si el cliente envia un campo y no esta en el DTO, se pierde en silencio** (no da 400). Solo campos con `@IsNotEmpty()` sin `@IsOptional()` causan 400 cuando faltan.

**Pattern `@IsNullable()`** — en `create-order.dto.ts` se define:

```typescript
const IsNullable = () => ValidateIf((_, v) => v !== null && v !== undefined);
```

Necesario porque el mobile envia `null` explicito (ej: `tableId: null` en ordenes de zona). `@IsOptional()` solo salta si la key FALTA; con `null` explicito `@IsString()` rechazaria. Usar `@IsNullable()` antes de `@IsString()` en campos opcionales que pueden venir como `null`.

### Estado de migracion Firebase → NestJS

| Coleccion | Firebase | MongoDB | Mobile escribe | Web POS escribe |
|-----------|----------|---------|----------------|-----------------|
| `products` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `categories` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `orders` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `customers` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `tables` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `invoices` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `payments` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `accountReceivables` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `attendance` | ✅ | ✅ migrado | NestJS | Firebase (legacy) |
| `cash_register_sessions` | ✅ | ✅ migrado | NestJS | — |
| `cash_register_events` | ✅ | ✅ migrado | NestJS | — |
| `chats` | ✅ | ✅ migrado | NestJS | — |
| `print_queue` | removida | ✅ reemplazada | **NestJS con WebSocket** | Firebase (legacy, eliminar) |
| `users` (staff) | ✅ | pendiente | — | Firebase |
| `suppliers`, `purchase_orders`, etc. | ✅ | pendiente | — | Firebase |

**Importante:** la migracion es **INSERT-ONLY by `_id`**. Los scripts de sync estan en `/var/www/arena-api/migration/` en el VPS (no en el repo). Antes del go-live final hay que re-correr los scripts para capturar ordenes nuevas que APKs viejos aun escriban a Firebase.

### Endpoints importantes

| Endpoint | Metodo | Descripcion |
|----------|--------|-------------|
| `/api/orders` | POST | Crear orden (mobile + web eventualmente) |
| `/api/orders/:id` | PATCH | Actualizar orden (status, items, etc.) |
| `/api/print-queue` | POST | Encolar job de impresion → emite WS `print:new-job` |
| `/api/print-queue/pending` | GET | Fallback polling para el print-service |
| `/api/print-queue/:id/status` | PATCH | Marcar job como `processing`/`done`/`failed` |

### Acceso al VPS

```bash
# Conexion SSH (autenticacion por key, no pide password)
ssh root@147.93.183.76

# O con alias si se configura ~/.ssh/config:
#   Host arena-vps
#     HostName 147.93.183.76
#     User root
```

Rutas importantes en el VPS:

| Ruta | Contenido |
|------|-----------|
| `/var/www/arena-api/` | Backend NestJS deployado (dist + node_modules + .env) |
| `/var/www/arena-api/dist/` | JS compilado (lo que se reemplaza en cada deploy) |
| `/var/www/arena-api/.env` | Variables de entorno (MongoDB URI, JWT secret, etc.) |
| `/var/www/arena-api/migration/` | Scripts de sync Firestore → MongoDB (no en el repo) |
| `/var/www/arena-api/uploads/` | Archivos subidos (imagenes, etc.) |

Software instalado: Node.js 22, pnpm, PM2, MongoDB 7, Nginx (reverse proxy HTTPS → puerto 3000).

### Comandos utiles

```bash
# ─── Desde tu PC (Windows/WSL) ───

# Build del backend (desde raiz del monorepo)
cd apps/api && ../../node_modules/.bin/nest.CMD build

# Dev local (con hot reload)
cd apps/api && pnpm start:dev

# ─── Remoto: sesion interactiva en el VPS ───
ssh root@147.93.183.76

# Dentro del VPS:
pm2 logs arena-api --lines 100         # Logs en vivo (Ctrl+C para salir)
pm2 logs arena-api --lines 50 --nostream  # Ultimas 50 lineas sin follow
pm2 restart arena-api                   # Restart del proceso
pm2 describe arena-api                  # Info del proceso (uptime, restarts, etc.)
mongosh arena                           # Shell de MongoDB (DB: arena)
nginx -t && systemctl reload nginx      # Recargar config Nginx

# ─── Remoto: one-liners desde tu PC (sin entrar al VPS) ───

# Ver logs PM2
ssh root@147.93.183.76 "pm2 logs arena-api --lines 100 --nostream"

# Ver errores PM2
ssh root@147.93.183.76 "pm2 logs arena-api --err --lines 50 --nostream"

# Restart PM2
ssh root@147.93.183.76 "pm2 restart arena-api"

# MongoDB shell
ssh root@147.93.183.76 "mongosh arena"
```

---

## Frontend Web POS — Deploy

El frontend Next.js corre en el **mismo VPS** que la API NestJS. Vercel **ya no se usa**. Output `standalone` en `next.config.ts` genera `.next/standalone/server.js` autocontenido.

### Infraestructura

| Campo | Valor |
|-------|-------|
| Dominio | `https://app.arenarestobar.com` (SSL Let's Encrypt) |
| Proceso | PM2 `arena-web` (id 13) |
| Puerto interno | `3002` (nginx proxy pasa a `127.0.0.1:3002`) |
| Script | `/var/www/arena-web/.next/standalone/server.js` |
| Env vars | `/var/www/arena-web-env/.env.production` (fuera del repo, persistente) |
| Bare repo | `/var/www/arena-web-repo.git` (recibe los push) |
| Nginx config | `/etc/nginx/sites-enabled/app.arenarestobar.com` |

### Deploy: `git push` con hook post-receive

El remote `vps` apunta al bare repo en el VPS. Al push a `main`, el hook `post-receive` hace build y reload automaticamente.

```bash
# Agregar remote una sola vez (ya agregado en este clone)
git remote add vps ssh://root@147.93.183.76/var/www/arena-web-repo.git

# Cada deploy
git push vps main
```

El hook (`/var/www/arena-web-repo.git/hooks/post-receive`) ejecuta:

1. `git checkout -f main` en `/var/www/arena-web/`
2. Copia `.env.production` desde `/var/www/arena-web-env/.env.production` (**antes** del build — `NEXT_PUBLIC_*` se bakea)
3. `pnpm install --frozen-lockfile --prefer-offline`
4. `rm -rf .next/cache` (asegura rebuild completo del env)
5. `pnpm build`
6. Copia `.next/static`, `public/` y `.env` al directorio `standalone`
7. `pm2 reload arena-web --update-env` (puerto 3002)

Log del deploy: `/var/log/arena-web-deploy.log` en el VPS.

### Comandos utiles en el VPS

```bash
# Ver logs PM2
ssh root@147.93.183.76 "pm2 logs arena-web --lines 100 --nostream"

# Ver log del ultimo deploy
ssh root@147.93.183.76 "tail -50 /var/log/arena-web-deploy.log"

# Restart manual
ssh root@147.93.183.76 "pm2 restart arena-web"

# Editar env vars (requiere rebuild — hacer nuevo push despues)
ssh root@147.93.183.76 "nano /var/www/arena-web-env/.env.production"
```

**Importante:**
- Cambios a `NEXT_PUBLIC_*` requieren rebuild (push nuevo) — se bakean en el build.
- Cambios a env vars server-only bastan con `pm2 reload arena-web --update-env` despues de editar `.env.production`.
- Print service **NO** se deploya al VPS — es local en la PC del restaurante.

---

## Mobile App — Migrada a NestJS

**Ya no lee/escribe Firebase directamente** (salvo assets Storage para fotos de asistencia). Todos los services usan `api.ts` → `https://arena-api.odincodex.com`. Shape del payload mantiene **compatibilidad dual** (`productName` + `name`, `totalPrice` + `total`) para compatibilidad con datos migrados del web POS legacy.

APK actual: `C:\Users\jofel\OneDrive\Escritorio\arena-restobar-20260518-1415.apk` (76MB).

Build APK documentado en memoria `reference_apk_build_windows.md`:
1. Copiar `mobile/` a `C:\arena\` (ruta corta) con robocopy
2. `pnpm install --ignore-workspace` (hoisted por `.npmrc`)
3. `cd android && gradlew.bat assembleRelease`
4. Copiar APK resultante a OneDrive\Escritorio

Build iOS en EAS (via `eas build --platform ios --profile production`). Credenciales Apple manejadas via App Store Connect API Key (`.p8`), no user login.

---

## Web POS Legacy (seccion original)

El contenido siguiente describe el **estado legacy** del web POS antes de la migracion. Sigue siendo valido para el codigo de Next.js que aun lee Firebase, pero **nuevas features deben usar NestJS**. Migrar gradualmente cada feature cuando se toque.

## Architecture

### Tech Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript
- **UI**: Tailwind CSS, Radix UI components, Lucide icons
- **Charts**: Recharts for data visualization
- **Backend**: Firebase (Firestore, Auth, Storage) — **legacy, en migracion a NestJS**
- **State Management**: Zustand
- **Forms**: React Hook Form with Yup validation
- **Authentication**: NextAuth.js + Firebase Auth
- **PDF Generation**: jsPDF, jsPDF-autotable
- **Date Handling**: date-fns, @formkit/tempo
- **Impresión Térmica**: Print Service local (Express, ESC/POS, PowerShell raw printing)

## Development Commands

```bash
# Development server with Turbopack
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Lint code (must pass before commits)
npm run lint

# Format code with Prettier
npm run format

# Check code formatting
npm run check-format

# ── Print Service (proyecto separado en print-service/) ──
cd print-service && npm install      # Instalar dependencias
cd print-service && npm run dev      # Iniciar en modo desarrollo (tsx)
cd print-service && npm run build    # Compilar TypeScript
cd print-service && npm start        # Iniciar compilado (producción)
# O doble-click: print-service/scripts/install.bat / start.bat
```

## Directory Structure

The project follows a feature-based architecture with clear separation of concerns:

```
src/
├── app/                      # Next.js App Router
│   ├── components/           # App-specific components (dashboard charts)
│   ├── private/             # Protected admin routes (/private/*)
│   ├── customer/            # Customer-facing interface (/customer/*)
│   ├── public/              # Public routes (/public/login)
│   └── api/                 # API routes (auth, external services)
├── shared/                  # Cross-cutting concerns
│   ├── ui/                  # Reusable UI components with public API
│   ├── hooks/               # Shared React hooks
│   ├── utils/               # Common utilities (date, currency, status)
│   ├── types/               # Shared TypeScript types and enums
│   ├── schemas/             # Yup validation schemas
│   ├── store/               # Zustand global state
│   ├── constantsRoutes/     # Centralized route definitions
│   └── index.ts             # Public API exports for shared resources
├── features/                # Business domain modules
├── components/              # Legacy components (being phased out)
├── services/                # Data access layer
│   └── firebase/            # Firebase services and configuration
├── modelTypes/              # Domain model TypeScript types
└── middleware.ts            # NextAuth route protection

print-service/                       # Proyecto standalone - Print Agent local
├── src/
│   ├── index.ts                     # Express server (puerto 6441, bind 127.0.0.1)
│   ├── escpos/
│   │   ├── commands.ts              # Constantes ESC/POS (32 chars/línea, POS-58)
│   │   ├── receiptBuilder.ts        # Genera buffer de bytes del recibo completo
│   │   └── qrGenerator.ts           # Código QR via GS ( k
│   ├── printer/
│   │   └── windowsPrinter.ts        # Envía bytes raw via PowerShell + winspool.Drv
│   └── types/
│       └── printRequest.ts          # Interfaces del payload de impresión
├── scripts/
│   ├── send-raw.ps1                 # Script PowerShell con C# P/Invoke (raw printing)
│   ├── install.bat                  # Doble-click: npm install + build
│   └── start.bat                    # Doble-click: iniciar servicio
├── package.json
├── tsconfig.json
├── .env                             # PRINTER_NAME=POS-58, PORT=6441
└── .env.example
```

### Feature Architecture

Each feature module follows a consistent, self-contained structure:

```
features/[domain]/
├── components/              # Domain-specific UI components
├── hooks/                   # Domain-specific React hooks
├── services/                # Business logic and data access
├── types/                   # Domain types and interfaces
│   └── schemas/             # Feature-specific validation schemas
├── utils/                   # Domain utilities
└── index.ts                 # Public API exports
```

Current feature domains: `supply-chain`, `accountsReceivable`, `attendance`, `categories`, `customer`, `employees`, `forms`, `invoices`, `payroll`, `pos`, `products`, `purchaseOrders`, `reports`, `suppliers`, `tables`.

## Key Architecture Patterns

### Authentication & Route Protection

- **Middleware**: `src/middleware.ts` protects `/private/*` and `/customer/*` routes
- **Role-based routing**: Centralized in `src/shared/constantsRoutes/routes.ts`
- **User roles**: `CUSTOMER`, `ADMIN`, `MANAGER` with different access levels
- **Route helpers**: `getDefaultRouteByRole()`, `isRouteAccessibleForRole()`

### Data Layer Architecture

- **Generic Services**: `src/services/firebase/genericServices.ts` provides CRUD operations for all entities
- **Specific Services**: Feature-specific services extend or complement generic operations
- **Firebase Integration**: All data access goes through Firebase Firestore with proper error handling
- **Type Safety**: All Firebase operations are typed with domain models from `src/modelTypes/`

### Component Organization Principles

- **Shared Components**: Available through `src/shared/index.ts` public API
- **Feature Components**: Self-contained within their respective feature modules
- **Legacy Migration**: Components in `src/components/` are being gradually moved to features
- **Public APIs**: Each feature exports only what other modules need through `index.ts`

### State Management Strategy

- **Global State**: Zustand stores in `src/shared/store/` (user auth, sidebar, customer cart)
- **Form State**: React Hook Form for all forms with Yup validation
- **Server State**: Custom hooks within features for data fetching and caching
- **Local State**: React hooks for component-specific state

## Code Quality Standards

### ESLint Configuration (Strict Enforcement)

The project enforces strict code quality through ESLint. **All code must pass lint checks before commits**.

Critical rules that must be followed:

- `@typescript-eslint/no-explicit-any`: "error" - Never use `any`, always provide proper types
- `@typescript-eslint/no-unused-vars`: "error" - Remove all unused variables
- `no-console`: "warn" - Use console only for debugging (warnings allowed)
- `no-debugger`: "error" - Never commit debugger statements
- `prefer-const`: "error" - Use const when variable isn't reassigned
- `prettier/prettier`: "error" - Code must be properly formatted

### Development Principles

The codebase emphasizes **SOLID**, **DRY**, **KISS** principles and "thinking React":

- **Single Responsibility**: Each feature, component, and service has one clear purpose
- **DRY Implementation**: Shared components in `/shared/ui/`, reusable services, common utilities
- **Component Reusability**: Extract similar logic into shared components
- **Type Safety**: Strict TypeScript throughout with proper interfaces

### Token Optimization Strategy

To maximize development efficiency and minimize token usage:

- **Delayed Formatting**: Write functional code first, fix formatting at the end of the session
- **Batch Formatting**: Run `npm run format` once after completing all code changes
- **Focus on Logic**: Prioritize implementing features and fixing bugs over formatting during development
- **End-of-Session Cleanup**: Always run linting and formatting before finalizing work

### Route Management

All routes are centralized in `src/shared/constantsRoutes/routes.ts`:

- **PUBLIC_ROUTES**: Accessible without authentication
- **CUSTOMER_ROUTES**: Customer-facing interface
- **PRIVATE_ROUTES**: Admin/staff interface
- **Route Functions**: Dynamic routes use functions like `PRODUCTS_DETAILS(id: string)`

Use these constants instead of hardcoded strings throughout the application.

## Important Implementation Notes

### Understanding the Domain Models (CRITICAL)

**Before working with any feature, you MUST read and understand the domain models and enums:**

#### Core Domain Types (`src/modelTypes/`)

- **REQUIRED READING**: Examine all TypeScript interfaces in this directory to understand data structures
- Key models include: `order.ts`, `product.ts`, `customer.ts`, `employee.ts`, `supplier.ts`, `attendance.ts`, `payroll.ts`
- Each model defines the shape of data used throughout the application
- Understanding these types is essential for proper TypeScript implementation

#### Business Enums (`src/modelTypes/enumShared.ts` and `src/shared/types/enumShared.ts`)

- **CRITICAL**: These enums define all business logic constants and status values
- Key enums include:
  - `UserRoleEnum`: ADMIN, MANAGER, CASHIER, WAITER, KITCHEN, CUSTOMER
  - `OrderStatusEnum`: PENDING, IN_PROGRESS, READY, DELIVERED, CANCELLED, PAID
  - `PaymentStatusEnum`: PENDING, PARTIAL, PAID, REFUNDED, CANCELLED
  - `PaymentMethodEnum`: CASH_BS, CASH_USD, CARD, TRANSFER, PAGO_MOVIL, MIXED
  - `TableStatusEnum`: PREPARING, ISAVAILABLE, OCCUPIED, RESERVED, CLEANING
  - `AttendanceStatusEnum`: PRESENT, ABSENT, LATE, EARLY_DEPARTURE, HOLIDAY, SICK_LEAVE, VACATION
  - `PurchaseOrderStatusEnum`: PENDING, APPROVED, RECEIVED, CANCELED, PARTIALLY_RECEIVED

**Why This Matters:**

- Ensures consistent use of status values across components
- Prevents hardcoded strings that can cause bugs
- Maintains business logic integrity
- Required for proper form validation and UI state management

### POS Module Known Issues

The POS system has specific behavior requirements:

- Clicking or pressing Enter should NOT automatically proceed to the next screen
- Payment processing should only occur when explicitly confirmed through "Process Payment" or similar actions
- Navigation flow must be intentional, not accidental

### Firebase Services Pattern

- Use `genericServices.ts` for standard CRUD operations
- Create feature-specific services (like `orderServices.ts`) for complex business logic
- All services handle Firebase Timestamp conversion automatically
- Error handling should be graceful with user-friendly messages

#### Firebase Query Optimization (CRITICAL)

**Avoid Compound Index Requirements:**

- **Never combine multiple `where` clauses with date ranges** - this requires Firebase compound indexes
- **Use simple queries + memory filtering instead:**

  ```typescript
  // ❌ Avoid - requires compound index
  (where('createdAt', '>=', startDate),
    where('createdAt', '<=', endDate),
    where('paymentStatus', '==', 'PAID'));

  // ✅ Prefer - single condition + memory filter
  where('paymentStatus', '==', 'PAID');
  // Then filter by date in memory using convertFirebaseDate()
  ```

- **Always use `convertFirebaseDate()` from `@/shared/utils/dateHelpers`** for date conversions
- **Filter arrays in memory** rather than complex Firebase queries

### Chart and Analytics

- **Recharts**: Used for data visualization (weekly sales charts)
- **Sales Analytics**: Centralized in `salesAnalyticsService.ts`
- **Dashboard Components**: App-specific charts in `src/app/components/dashboard/`

### Impresión Térmica POS-58 (Print Service)

#### Arquitectura

```
[VPS - POS Web App (nginx + PM2)]  <--->  [Navegador en PC restaurante]  -fetch-> [localhost:6441 Print Service]  --> [POS-58 USB]
```

El POS corre en el VPS (nube) y NO tiene acceso a la impresora local. La solución es un **print agent local** (`print-service/`) que corre en la PC del restaurante. El navegador hace `fetch("http://127.0.0.1:6441/print")` con los datos de la orden, y el print service genera comandos ESC/POS y los envía via raw printing (Windows API winspool.Drv).

#### Impresora

- **Modelo:** Roccia RC-5801 (compatible POS-58)
- **Ancho:** 58mm (32 caracteres por línea)
- **Conexión:** USB (aparece como "POS-58" en Windows)
- **Puerto Windows:** USB002
- **Nombre en .env:** `PRINTER_NAME=POS-58`

#### Endpoints del Print Service (`http://127.0.0.1:6441`)

| Endpoint | Método | Descripción |
|----------|--------|-------------|
| `/status` | GET | Health check — devuelve printers.receipt/kitchen/bar |
| `/printers` | GET | Lista impresoras instaladas en Windows vía PowerShell |
| `/print` | POST | Imprime factura/recibo en `RECEIPT_PRINTER` |
| `/print-comanda` | POST | Divide ítems por `station` y envía a `KITCHEN_PRINTER` y/o `BAR_PRINTER` |

#### Formato del Recibo (32 chars)

1. Header centrado: nombre negocio (Caolis), subtítulo, dirección, teléfono, RIF
2. Info orden: número, fecha, hora, mesa (si aplica)
3. Productos: `{cant}x {nombre}...${total}` + precio unitario si qty > 1
4. Totales: subtotal, IVA 16%, TOTAL (negrita)
5. Pagos: método + monto por cada pago
6. QR Pago Móvil (opcional, si se envía `qrData`)
7. Footer: agradecimiento + fecha/hora + "Sistema POS by OdinSyst"
8. Corte parcial de papel

#### Seguridad del Print Service

- **Bind:** Solo `127.0.0.1` (no accesible desde la red local)
- **CORS:** `origin: '*'` — abierto porque el servicio solo escucha en loopback, no hay riesgo de acceso externo
- **⚠️ IMPORTANTE:** No usar CORS restrictivo con función `origin: (origin, callback)` — Chrome envía el Origin de la página del POS (`https://app.arenarestobar.com`) pero el header devuelto puede no coincidir, generando error CORS. Usar `cors({ origin: '*' })` siempre.

#### Archivos Clave en el POS Web App

| Archivo | Función |
|---------|---------|
| `src/features/pos/services/thermalPrintService.ts` | Cliente fetch al print service: `checkPrintService()`, `buildPrintPayload()`, `printThermalReceipt()` |
| `src/features/pos/Receipt.tsx` | Componente visual del recibo (CSS 58mm para impresión browser) |
| `src/app/private/pos/receipt/[orderId]/page.tsx` | Página de recibo: botón "Imprimir Ticket", indicador estado impresora, auto-print al cargar |
| `src/app/private/pos/payment/[orderId]/page.tsx` | Página de pago: auto-print fire-and-forget al procesar pago exitoso |

#### Flujo de Impresión

1. **Auto-print al pagar:** Cuando se procesa un pago exitosamente en `payment/[orderId]/page.tsx`, se hace `printThermalReceipt(order, payments).catch(() => {})` fire-and-forget antes de redirigir al recibo
2. **Auto-print al cargar recibo:** En `receipt/[orderId]/page.tsx`, al cargar la página se verifica si el print service está activo (`checkPrintService()`) y si sí, se auto-imprime una vez (controlado con `useRef` para evitar doble ejecución en React StrictMode)
3. **Reimpresión manual:** Botón "Imprimir Ticket" en la página de recibo (solo visible si impresora está conectada)
4. **Fallback browser:** Botón "Imprimir Recibo" siempre disponible, usa `window.print()` con CSS optimizado para 58mm

#### Indicador de Estado de Impresora

En la página de recibo se muestra un badge con punto de color:
- **Gris** (`null`): Verificando conexión...
- **Verde** (`true`): Impresora conectada
- **Rojo** (`false`): Impresora desconectada (el botón "Imprimir Ticket" se oculta)

#### Payload de Impresión (PrintRequest)

```typescript
{
  businessName: "Caolis",
  businessSubtitle: "Restaurante & Gastronomia",
  address: "Av. Principal, C.C. Plaza",
  phone: "+58(212)555-1234",
  rif: "J-40123456-7",
  orderNumber: "A1B2C3D4",       // order.id.slice(-8).toUpperCase()
  date: "10/02/2026",            // toLocaleDateString('es-VE')
  time: "14:30",                 // toLocaleTimeString('es-VE', {hour, minute})
  table: "Mesa 5",               // order.tableId o undefined
  items: [{ quantity, name, unitPrice, total }],
  subtotal: 25.00,
  tax: 4.00,
  taxLabel: "IVA (16%)",
  total: 29.00,
  currency: "USD",
  payments: [{ method, methodLabel, amount }],
  footerMessage: "Gracias por su preferencia!",
  footerBrand: "Sistema POS by OdinSyst"
}
```

#### Instalación en PC del Restaurante

```bash
cd print-service
npm install                    # O doble-click scripts/install.bat
cp .env.example .env           # Editar PRINTER_NAME si es diferente
npm run dev                    # O doble-click scripts/start.bat
```

**Verificación:** Abrir `http://localhost:6441/status` en el navegador, debe responder `{"status":"ok","printer":"POS-58",...}`

**Auto-inicio (opcional):** Crear Tarea Programada de Windows que ejecute `start.bat` al login del usuario.

#### Configuración de 3 Impresoras

El print service soporta 3 impresoras configurables en `.env`:

```env
RECEIPT_PRINTER=POS-58        # Facturas/recibos al cliente
KITCHEN_PRINTER=POS-COCINA    # Comandas de cocina (platos, pizzas, etc.)
BAR_PRINTER=POS-58            # Comandas de barra (bebidas, refrescos)
```

- Los ítems del `OrderItem` tienen campo `station: 'KITCHEN' | 'BAR' | null`
- Al llamar `/print-comanda`, el server filtra por `station` y envía cada grupo a su impresora
- Ítems sin station o con `station: null` van a `KITCHEN_PRINTER` por defecto
- El campo `station` se asigna automáticamente al agregar productos a la orden (viene del `Product.station`)
- Los productos se marcaron masivamente con `migrate-product-stations.mjs` usando palabras clave de categoría

#### Scripts de Administración de Impresoras

| Script | Función |
|--------|---------|
| `scripts/diagnose.ps1` | Ver impresoras Windows + estado del servicio |
| `scripts/setup-printers.ps1` | Instalar nueva impresora automáticamente (detecta puerto USB libre, usa mismo driver que POS-58) |
| `scripts/test-print.ps1` | Enviar comanda y factura de prueba via el servicio |
| `scripts/test-cocina.ps1` | Enviar bytes ESC/POS directo a POS-COCINA (sin pasar por el servicio) |

#### Página de Test Web

`/private/test-print` — página en el web app para probar impresión desde el navegador. Muestra estado del servicio, impresoras configuradas, y botones para enviar comanda de prueba y factura de prueba.

#### Troubleshooting Print Service

- **"Servicio no disponible"**: El `start.bat` no está corriendo. Abrir en Windows.
- **"Print failed: Cannot open printer"**: El nombre en `.env` no coincide. Ejecutar `diagnose.ps1` para ver nombres exactos.
- **CORS error desde la web**: Usar `cors({ origin: '*' })` en `index.ts`. NO usar función origin con callback — Chrome puede enviar un Origin que no coincide con el header devuelto.
- **Mixed Content (HTTPS → HTTP bloqueado)**: En Chrome ir a `chrome://flags/#unsafely-treat-insecure-origin-as-secure` y agregar `http://127.0.0.1:6441`. Relanchar Chrome.
- **Timeout (8s)**: Impresora apagada o sin papel. Verificar conexión USB.
- **Segunda impresora no aparece en Windows**: Ejecutar `setup-printers.ps1` como administrador para instalarla con el driver de POS-58.

### Migration Strategy

The project is actively migrating from a legacy structure to the current feature-based architecture:

- New development should use the feature-based structure
- Legacy components in `src/components/` are being gradually moved to appropriate features
- Both structures coexist during the transition period

---

## Eliminar Ordenes y Liberar Mesas (CRITICO)

Al eliminar una orden que tiene mesa asignada (`tableId`), SIEMPRE actualizar los **3 campos** de la mesa:

```javascript
// Eliminar orden
await db.collection('orders').doc(orderId).delete();

// Liberar mesa - LOS 3 CAMPOS SON OBLIGATORIOS
await db.collection('tables').doc(tableId).update({
  status: 'ISAVAILABLE',    // Enum TableStatusEnum.ISAVAILABLE
  isAvailable: true,         // Campo booleano legacy - SI NO SE PONE, LA MESA QUEDA EN ROJO
  orderId: null,
});
```

**IMPORTANTE**: La UI del POS (`/private/pos/page.tsx`) verifica AMBOS campos para mostrar la mesa como ocupada (roja):
- Linea 225: `if (table.status === 'OCCUPIED') return 'occupied'`
- Linea 226: `if (!table.isAvailable) return 'occupied'`

Si solo se actualiza `status` sin `isAvailable: true`, la mesa sigue apareciendo en rojo. Igualmente al ocupar: `status: 'OCCUPIED'`, `isAvailable: false`, `orderId: <id>`.

---

## 🚀 CONTINUACIÓN DE SESIONES

### 📍 PUNTO DE PARTIDA (Última Actualización: 2026-02-10)

**ARCHIVOS DE DOCUMENTACIÓN COMPLETA:**
- `CLAUDE.md` - Este archivo (arquitectura y guías generales)
- `SESSION_NOTES.md` - Detalles de la última sesión de trabajo (historico Vercel, ya no aplica)

**Al inicio de cada nueva sesión, LEER EN ORDEN:**
1. ✅ Este archivo (`CLAUDE.md`) - Arquitectura general + deploy actual al VPS
2. ✅ `SESSION_NOTES.md` - Contexto de sesiones anteriores (referencias a Vercel son historicas)

---

### 🎯 TRABAJO RECIENTE (Sesión 2026-02-10)

#### ✅ Impresión Térmica POS-58 Implementada

**1. Print Service Local creado (`print-service/`)**
- Proyecto standalone Express en puerto 6441, bind solo a 127.0.0.1
- Generación de comandos ESC/POS para recibos de 58mm (32 chars/línea)
- Raw printing via PowerShell + winspool.Drv (C# P/Invoke)
- Soporte QR code, negrita, alineación centrada, corte de papel
- Scripts batch para instalación y arranque (doble-click)

**2. Cliente de impresión en Web App**
- **Nuevo:** `src/features/pos/services/thermalPrintService.ts`
- Funciones: `checkPrintService()`, `buildPrintPayload()`, `printThermalReceipt()`
- Timeout de 8 segundos, manejo graceful de errores

**3. Receipt.tsx actualizado para 58mm**
- CSS de impresión cambiado de 80mm a 58mm (3 lugares)

**4. Página de recibo mejorada**
- **Archivo:** `src/app/private/pos/receipt/[orderId]/page.tsx`
- Indicador de estado impresora (verde/rojo)
- Botón "Imprimir Ticket" (impresión térmica directa)
- Auto-impresión al cargar página (`useRef` para evitar doble en StrictMode)
- Fallback "Imprimir Recibo" con `window.print()` siempre disponible

**5. Página de pago con auto-print**
- **Archivo:** `src/app/private/pos/payment/[orderId]/page.tsx`
- Auto-print fire-and-forget al procesar pago exitoso y pago pendiente
- No bloquea el flujo si la impresora no está disponible

---

### 🎯 TRABAJO ANTERIOR (Sesión 2025-10-02)

#### ✅ Problemas Resueltos

**1. Toast Duplicado de Tasa BCV**
- **Archivo:** `src/app/private/pos/payment/[orderId]/page.tsx`
- **Solución:** `useRef` (`bcvToastShownRef`) para una sola ejecución

**2. Scraping BCV Mejorado**
- **Archivo:** `src/shared/utils/getPriceDolar.ts`
- Múltiples selectores de fallback, logging detallado

**3. Documentación Completa**
- **Archivos creados:** `SESSION_NOTES.md`, `DEPLOYMENT.md`

#### 🌐 Deployment (historico de Vercel — YA NO APLICA)
- **URL actual:** https://app.arenarestobar.com (VPS, no Vercel)
- **Metodo actual:** `git push vps main` (ver seccion "Frontend Web POS — Deploy")
- **Historico:** El proyecto estuvo en Vercel hasta la migracion al VPS. Ese deployment ya no se actualiza.

---

### 🛠️ COMANDOS ESENCIALES PARA CONTINUACIÓN

```bash
# RUTA CORRECTA DEL PROYECTO (SIEMPRE USAR)
cd /mnt/c/Users/jofel/RepositoriosPersonales/calolisPos-odinSyst
# O en Windows nativo:
cd C:\Users\jofel\RepositoriosPersonales\arenaRestobar-pos

# Inicio de sesión
git log --oneline -10
cat SESSION_NOTES.md

# Desarrollo Web App
cmd.exe /c "npm run dev"
cmd.exe /c "npm run build"

# Print Service (en terminal separada)
cd print-service && npm run dev       # Desarrollo con tsx
cd print-service && npm run build     # Compilar
cd print-service && npm start         # Producción

# Verificar Print Service
# Abrir en navegador: http://localhost:6441/status

# Deployment al VPS (solo web app, print-service NO se deploya)
git push vps main

# Ver logs del ultimo deploy
ssh root@147.93.183.76 "tail -50 /var/log/arena-web-deploy.log"

# Ver logs PM2 en vivo
ssh root@147.93.183.76 "pm2 logs arena-web --lines 100 --nostream"
```

---

### ⚠️ PROBLEMAS CONOCIDOS

**Scraping BCV:**
- **Estado:** Mejorado pero puede fallar
- **Fallback:** Retorna tasa por defecto (36.5)
- **Logging:** Detallado para diagnóstico

---

### 📋 TAREAS PENDIENTES

- [ ] Resolver problema de Git remote
- [ ] Considerar API alternativa para tasa BCV
- [ ] Optimizar console.log para producción
- [ ] Verificar comportamiento de toast único en producción
- [ ] Probar impresión térmica end-to-end en PC del restaurante
- [ ] Configurar auto-inicio del print service (Tarea Programada de Windows)
- [ ] Agregar QR de Pago Móvil al recibo (enviar `qrData` en payload)
- [ ] Hacer build + deploy de la web app con los cambios de impresión

---

### 🎓 LECCIONES APRENDIDAS RECIENTES

1. **`useRef` es útil para controlar side effects** que no deben repetirse en React Strict Mode
2. **Puppeteer requiere Chrome instalado:** `npx puppeteer browsers install chrome`
3. **Múltiples selectores de fallback** hacen el scraping más robusto
4. **Build en Windows (cmd.exe) más confiable** que WSL para dependencias nativas
5. **Deploy via `git push vps main`** al bare repo en el VPS — hook post-receive build + pm2 reload automatico
6. **ESLint requiere `_` prefix** para variables catch no utilizadas
7. **`localhost` es origen seguro en Chrome/Edge** - permite HTTP fetch desde página HTTPS (crucial para print service)
8. **winspool.Drv + PowerShell** es la forma más confiable de raw printing en Windows sin dependencias nativas de Node
9. **Fire-and-forget pattern** (`promise.catch(() => {})`) es ideal para impresión que no debe bloquear el flujo del usuario
10. **Print service debe ser standalone** (no parte de Next.js) porque el servidor en la nube no puede acceder a hardware local de la PC del restaurante

---

### 📊 ÚLTIMA BUILD

- **Tiempo:** ~71 segundos
- **Advertencias ESLint:** ~100+ (permitidas)
- **Errores:** 0
- **Bundle size (payment page):** ~388 kB
- **pnpm version:** 10.17.1

---

**Para detalles completos de la última sesión, ver `SESSION_NOTES.md`**
**Para instrucciones de deployment, ver la seccion "Frontend Web POS — Deploy" al principio de este archivo** (DEPLOYMENT.md era de Vercel, obsoleto)
