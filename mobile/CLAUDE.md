# Arena Restobar - Contexto del Proyecto

- no usar any siempre tipear correctamente
- Escribir en espanol para logs y UI (la app es para Venezuela)
- Nombres de variables y funciones en ingles

## Resumen General

Arena Restobar es un sistema de gestion para restaurante con 4 repositorios:

| Repo | Ruta | Stack | Proposito |
|------|------|-------|-----------|
| **Web POS** | `/mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/` | Next.js 16 + Firebase + Zustand + TailwindCSS | Panel administrativo y POS para cajeros/admin |
| **Mobile App** | `/mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/mobile/` | React Native (Expo 54) + Firebase + Zustand | App para clientes, mesoneros y cajeros |
| **Landing Page** | `/home/jofelvi/arena-landing/` | Next.js 16 + TailwindCSS 4 | Pagina publica del restaurante con menu |
| **Print Service** | `/mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/print-service/` | Node.js + Express + TypeScript | Servidor local de impresion termica POS-58 |

Los repos web/mobile comparten el **mismo proyecto Firebase** (Firestore, Auth, Storage). El Print Service es local (solo escucha en 127.0.0.1).

---

## Arquitectura Firebase (Compartida)

### Colecciones Firestore

| Coleccion | Usada por | Descripcion |
|-----------|-----------|-------------|
| `users` | Web POS | Staff del restaurante (admin, manager, cashier, waiter, kitchen). Shape: `{name, email, role, isActive}` |
| `customers` | Mobile App | Clientes registrados desde la app. Shape: `{name, email, phone, address, role, isActive, createdAt}` |
| `products` | Ambos | Productos del menu. Campos clave: `{name, price, categoryId, isActive, isForSale, imageUrl, stock}` |
| `categories` | Ambos | Categorias de productos. Shape: `{name, description, isActive, isForSale, imageUrl}` |
| `orders` | Ambos | Ordenes/pedidos. **Campos duales para compatibilidad**: items usan `productName`+`name` y `totalPrice`+`total` |
| `tables` | Ambos | Mesas del restaurante. Shape: `{name, capacity, status, orderId}` |
| `invoices` | Ambos | Facturas. Creadas desde web o mobile al cobrar |
| `payments` | Ambos | Registros de pago individual |
| `attendances` | Ambos | Registros de asistencia de mesoneros (check-in/check-out con selfie y GPS) |
| `cash_register_sessions` | Mobile | Sesiones de caja (apertura/cierre con ciclos de facturacion) |
| `cash_register_events` | Mobile | Timeline de eventos por sesion (orden creada, pago procesado, mesa liberada) |
| `print_queue` | Ambos | Cola de impresion: mobile escribe, print-service escucha y envía a impresora |
| `accountReceivables` | Ambos | Cuentas por cobrar (credito). Cajero marca "Dejar Pendiente", web POS las gestiona |
| `chats` | Mobile | Chats mesonero-cliente por orden |

### Autenticacion

- Firebase Auth con email/password y Google OAuth
- Al hacer login en mobile, se busca en `customers` primero, luego en `users` (para staff del POS web)
- El campo `role` determina la interfaz: `CASHIER` -> tabs de cajero, `WAITER/ADMIN/MANAGER` -> tabs de mesonero, `CUSTOMER` -> tabs de cliente

---

## Mobile App (Este Repo)

### Stack Tecnologico

- **Framework**: React Native con Expo SDK 54
- **Lenguaje**: TypeScript (strict mode)
- **Estado**: Zustand v5 (cartStore con persistencia AsyncStorage, authStore y waiterOrderStore sin persistencia)
- **Navegacion**: React Navigation v7 (native-stack + bottom-tabs)
- **Firebase**: firebase v12 (Auth, Firestore, Storage)
- **UI**: Ionicons, expo-linear-gradient, tema custom amber/dark

### Estructura de Archivos

```
mobile/src/
├── types/
│   ├── enums.ts          # Enums compartidos (UserRoleEnum, OrderStatusEnum, TableStatusEnum, etc.)
│   ├── models.ts         # Interfaces (Product, Order, Customer, Table, Invoice, Payment, CartItem, etc.)
│   └── index.ts          # Barrel export
├── constants/
│   ├── theme.ts          # COLORS, SPACING, BORDER_RADIUS, FONT_SIZE, FONT_WEIGHT, SHADOWS
│   └── index.ts
├── services/
│   ├── firebase.ts       # Inicializacion Firebase (db, auth, storage)
│   ├── categoryService.ts
│   ├── productService.ts
│   ├── orderService.ts         # createOrder, createWaiterOrder, createCashierOrder, addItemsToOrder, subscribeToAllZoneOrders
│   ├── customerService.ts
│   ├── tableService.ts         # getAllTables, subscribeToTables, updateTableStatus
│   ├── invoiceService.ts       # createInvoice, generateInvoiceNumber
│   ├── paymentService.ts       # createPayment
│   ├── printQueueService.ts    # enqueuePrintComanda, enqueuePrintReceipt (encola en Firestore print_queue)
│   ├── cashRegisterService.ts  # openSession, closeSession, getActiveSession, logEvent, getSessionHistory
│   ├── chatService.ts          # Chat mesonero-cliente por orden
│   ├── attendanceService.ts    # checkIn, checkOut con selfie y geofence
│   ├── waiterAssignmentService.ts # getActiveWaiters, asignacion de mesoneros
│   ├── adminPinService.ts      # Validacion PIN de admin para acciones protegidas (reversion entregas)
│   ├── bcvRateService.ts       # Tasa BCV (USD/Bs) para conversion de moneda
│   ├── locationService.ts      # Geofence del club, distancia GPS
│   ├── storageService.ts       # Firebase Storage (fotos asistencia)
│   ├── dateUtils.ts            # toSafeDate (Timestamp -> Date)
│   ├── googleAuth.ts           # Hook useGoogleAuth
│   ├── notificationService.ts
│   └── index.ts
├── store/
│   ├── authStore.ts      # Auth + resolveUserRole (busca en customers + users)
│   ├── cartStore.ts      # Carrito del cliente (con persistencia AsyncStorage)
│   ├── waiterOrderStore.ts # Orden en progreso del mesonero (SIN persistencia). State: items, tableId, tableName, sector, notes, isTakeaway
│   └── index.ts
├── navigation/
│   ├── types.ts          # RootStackParamList, MainTabParamList, WaiterTabParamList, CashierTabParamList
│   ├── AppNavigator.tsx  # Routing por rol: Auth -> Cashier/Waiter/Customer stacks
│   └── index.ts
├── components/
│   ├── CategoryCard.tsx  # Card de categoria con imagen/gradient
│   ├── ProductCard.tsx   # Card de producto con boton agregar
│   ├── SearchBar.tsx     # Barra de busqueda
│   ├── FloatingCartButton.tsx
│   ├── TableCard.tsx     # Card de mesa con color por estado + nombre de mesonero asignado
│   ├── TransferModal.tsx # Modal para traspasar pedido entre mesas y zonas (4 escenarios)
│   ├── ErrorBoundary.tsx
│   └── index.ts
└── screens/
    ├── auth/
    │   ├── LoginScreen.tsx
    │   └── RegisterScreen.tsx
    ├── home/
    │   └── HomeScreen.tsx      # Grid de categorias + busqueda
    ├── products/
    │   └── ProductsScreen.tsx  # Lista de productos con modal detalle
    ├── cart/
    │   └── CartScreen.tsx      # Carrito del cliente
    ├── orders/
    │   ├── OrdersScreen.tsx    # Lista de ordenes del cliente
    │   └── OrderDetailScreen.tsx # Detalle real-time + entregas parciales + toggle takeaway + agregar items
    ├── profile/
    │   └── ProfileScreen.tsx   # Perfil editable (reutilizado por customer y waiter)
    ├── waiter/
    │   ├── TablesScreen.tsx          # Grid de mesas real-time + nombre mesonero + long-press traspasar (compartido con cajero)
    │   ├── WaiterMenuScreen.tsx      # Catalogo por categorias
    │   ├── WaiterCreateOrderScreen.tsx # Crear orden para mesa/zona + toggle "Para llevar" + agregar items
    │   ├── WaiterOrdersScreen.tsx    # Historial ordenes del mesonero
    │   ├── WaiterPaymentScreen.tsx   # Cobro efectivo + factura
    │   ├── WaiterAttendanceScreen.tsx # Registro asistencia (selfie + GPS)
    │   └── ZonesScreen.tsx           # Ordenes por zona del mesonero + boton traspasar
    ├── cashier/
    │   ├── CashierOrdersScreen.tsx   # Pantalla principal cajero (abrir/cerrar caja + ordenes pendientes)
    │   ├── CashierCreateOrderScreen.tsx # Crear orden desde caja (con picker de mesonero)
    │   ├── CashierPaymentScreen.tsx  # Cobro multi-metodo + "Dejar Pendiente" (credito/cuenta por cobrar)
    │   ├── CashierZonesScreen.tsx    # Todas las ordenes de zona (sin filtro de usuario)
    │   ├── CashierCloseScreen.tsx    # Resumen y cierre de caja
    │   ├── CashierHistoryScreen.tsx  # Historial de sesiones con timeline de eventos
    │   └── index.ts
    ├── chat/
    │   └── ChatScreen.tsx            # Chat interno
    └── index.ts
```

### Navegacion por Rol

```
AppNavigator
  -> No autenticado: AuthStack (Login, Register)
  -> CASHIER: CashierStack
      CashierTabs (Caja | Mesas | Zonas | Perfil)
      + CashierCreateOrder, CashierPayment, CashierClose, CashierHistory, Products, OrderDetail
  -> WAITER/ADMIN/MANAGER: WaiterStack
      WaiterTabs (Mesas | Menu | Pedidos | Asistencia | Perfil)
      + WaiterCreateOrder, WaiterPayment, Products, OrderDetail, Zones
  -> CUSTOMER: MainStack
      MainTabs (Inicio | Carrito | Pedidos | Perfil)
      + Products, OrderDetail
```

### Tema Visual

- **Primario**: Amber (#F59E0B)
- **Background**: Dark (#0C0A09, #1C1917)
- **Surface**: #292524
- **Text**: White (#FFFFFF) / Secondary (#A8A29E)
- Iconos: Ionicons de @expo/vector-icons

### Compatibilidad de Datos con Web POS

Al crear ordenes desde mobile (mesonero), los items escriben campos duplicados:
- `productName` (mobile) + `name` (web POS)
- `totalPrice` (mobile) + `total` (web POS)

Esto permite que las ordenes sean legibles por ambos sistemas.

### Funcionalidades Principales

#### Pedidos y Entregas
- **Crear pedidos**: Para mesa o zona, con toggle "Para llevar" (orderType: takeaway/dine-in/zone)
- **Agregar items a pedidos existentes**: Mesonero (sus propias ordenes) y cajero (cualquier orden activa). Fusiona items pendientes, respeta items ya entregados con `deliveredQty`
- **Entregas parciales**: En OrderDetailScreen, marcar items como entregados (incrementa `deliveredQty`). Reversion requiere PIN de admin via `adminPinService`
- **Toggle "Para llevar"**: Disponible al crear y post-creacion en OrderDetailScreen

#### Traspasar Pedidos (TransferModal)
- **Long-press en mesa ocupada** o **boton "Traspasar" en zona** abre modal
- 4 escenarios: Mesa->Mesa, Mesa->Zona, Zona->Mesa, Zona->Zona
- Actualiza `tableId`, `tableName`, `sector` en la orden + libera/ocupa mesas segun corresponda

#### Impresion
- `printQueueService.enqueuePrintComanda()` encola comanda con items separados por estacion (KITCHEN/BAR)
- `printQueueService.enqueuePrintReceipt()` encola recibo con pagos
- Muestra tipo de pedido: "En mesa", "PARA LLEVAR", "Zona: Piscina", etc.

#### Mesas
- Grid real-time con `subscribeToTables()`
- Muestra **nombre del mesonero** asignado en cada mesa ocupada (fetch de la orden)
- Colores por estado: verde (disponible), rojo (ocupada), azul (reservada), gris (limpiando)

### Modulo Cajero

El cajero tiene su propio stack con funcionalidades especificas:

- **Apertura/Cierre de Caja**: Ciclos de facturacion con hora inicio/fin. Puede haber multiples ciclos por dia y por diferentes usuarios.
- **Crear Ordenes**: Similar al mesonero pero con picker de mesonero opcional. Si asigna mesonero, aplica 10% cargo de servicio. Botones: "Enviar" y "Enviar y Cobrar".
- **Cobro Multi-metodo**: Efectivo USD, Efectivo Bs, Tarjeta, Transferencia, Pago Movil. Pagos mixtos con conversion BCV.
- **Dejar Pendiente (Credito)**: Marca orden como cuenta por cobrar. Crea documento en `accountReceivables` con vencimiento +30 dias, status PENDING, invoiceNumber INV-{orderId}. Libera mesa y actualiza orden a `status: DELIVERED, paymentStatus: PENDING`.
- **Agregar items**: Puede agregar productos a cualquier orden activa (no solo las propias).
- **Zonas**: Ve TODAS las ordenes de zona (no filtrado por usuario como el mesonero).
- **Historial**: Sesiones pasadas con timeline de eventos (ordenes creadas, pagos procesados, mesas liberadas).
- **Resumen de Cierre**: Total facturado (USD + Bs), desglose por metodo de pago, cantidad de ordenes.

### Coleccion `cash_register_sessions`
```typescript
{
  id: string;
  userId: string;        // UID del cajero
  userName: string;
  status: 'open' | 'closed';
  openedAt: Timestamp;
  closedAt?: Timestamp;
  summary?: {            // Se llena al cerrar
    totalOrders: number;
    totalAmount: number;   // USD
    totalAmountBs: number; // Bs al momento del cierre
    byPaymentMethod: { method, methodLabel, count, amount }[];
  };
}
```

### Coleccion `cash_register_events`
```typescript
{
  sessionId: string;
  type: 'session_opened' | 'session_closed' | 'order_created' | 'payment_processed' | 'table_freed';
  description: string;
  orderId?: string;
  amount?: number;
  createdAt: Timestamp;
}
```

### Build APK

```bash
# Desde WSL con Gradle (requiere JAVA_HOME de Android Studio)
cd /mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/mobile
JAVA_HOME="C:\Program Files\Android\Android Studio\jbr" cmd.exe /c "cd android && gradlew.bat assembleRelease"
# APK generada en: android/app/build/outputs/apk/release/app-release.apk (~32MB)

# Nota: build.gradle tiene externalNativeBuild.cmake.buildStagingDirectory = "C:\b\arena"
# para evitar error de paths > 260 chars en Windows
```

### Firebase Admin SDK

- **Service Account Key**: `/mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/serviceAccountKey.json`
- Se usa para cambiar contraseñas de usuarios demo, crear asistencias, y queries administrativas
- Script runner temporal en `/tmp/firebase-admin-script/` con `firebase-admin` instalado

### Verificacion

```bash
cd /mnt/c/Users/jofel/RepositoriosPersonales/arenaRestobar-pos/mobile
npx tsc --noEmit       # 0 errores
npx expo start         # Iniciar dev server
```

---

## Web POS

### Stack

- Next.js 16 con Turbopack, React 19, TypeScript
- Firebase 11 (Auth, Firestore, Storage)
- Zustand para estado
- TailwindCSS + Radix UI
- react-hook-form + yup para formularios
- @tanstack/react-table para tablas
- jsPDF para reportes
- recharts para graficos

### Estructura

```
arenaRestobar-pos/src/
├── app/              # Next.js App Router (paginas)
├── components/       # Componentes generales
├── features/         # Modulos por dominio:
│   ├── pos/          # Punto de venta (ordenes, mesas, cocina)
│   ├── products/     # Gestion de productos
│   ├── categories/   # Gestion de categorias
│   ├── invoices/     # Facturacion
│   ├── tables/       # Gestion de mesas
│   ├── users/        # Gestion de staff
│   ├── customer/     # Gestion de clientes
│   ├── employees/    # Empleados
│   ├── attendance/   # Asistencia
│   ├── payroll/      # Nomina
│   ├── suppliers/    # Proveedores
│   ├── purchaseOrders/ # Ordenes de compra
│   ├── reports/      # Reportes
│   ├── settings/     # Configuracion
│   └── ...
├── services/firebase/ # 18 archivos de servicios Firebase
├── shared/
│   ├── types/enumShared.ts  # FUENTE DE VERDAD de enums
│   ├── hooks/
│   ├── store/
│   ├── ui/           # Componentes UI compartidos (Header, Sidebar, etc.)
│   ├── schemas/
│   └── utils/
├── modelTypes/       # Interfaces TypeScript de modelos
└── middleware.ts
```

### Enums Fuente de Verdad

El archivo `src/shared/types/enumShared.ts` del web POS es la fuente de verdad para todos los enums. El mobile (`src/types/enums.ts`) debe mantener paridad con este archivo.

Enums compartidos principales:
- `UserRoleEnum`: admin, manager, cashier, waiter, kitchen, customer
- `OrderStatusEnum`: PENDING, IN_PROGRESS, READY, DELIVERED, CANCELLED, PAID
- `PaymentMethodEnum`: CASH_BS, CASH_USD, CARD, TRANSFER, PAGO_MOVIL, MIXED, PENDING
- `PaymentStatusEnum`: pending, partial, paid, refunded, cancelled
- `TableStatusEnum`: PREPARING, ISAVAILABLE, OCCUPIED, RESERVED, CLEANING
- `InvoiceStatusEnum`: pending, partially_paid, paid, overdue, cancelled
- `OrderTypeEnum`: dine-in, takeaway, zone
- `ZoneSectorEnum`: piscina, tenis, futbol, beisbol, salon_principal, canchas

---

## Landing Page

### Stack
- Next.js 16, React 19, TailwindCSS 4, TypeScript

### Estructura
```
arena-landing/src/
├── app/
│   ├── layout.tsx     # Root layout con metadata
│   ├── page.tsx       # Pagina principal
│   └── globals.css    # Estilos globales + Tailwind
├── components/
│   ├── Header.tsx     # Navegacion con logo
│   ├── Hero.tsx       # Banner principal
│   ├── Menu.tsx       # Menu del restaurante (renderiza menuData)
│   ├── About.tsx      # Seccion sobre nosotros
│   ├── Contact.tsx    # Info de contacto
│   ├── Footer.tsx     # Pie de pagina
│   └── PromoCarousel.tsx # Carrusel de promos
└── data/
    └── menu.ts        # Datos estaticos del menu (menuData: MenuCategory[])
```

### Assets
- `public/images/logo.jpeg` - Logo del restaurante

---

## Decisiones Importantes

1. **Mesoneros usan Firebase Auth del web POS**: No necesitan cuenta nueva. Se buscan en coleccion `users` si no estan en `customers`.
2. **Mesoneros solo cobran en efectivo**: USD y Bs. Cajeros desde mobile cobran con todos los metodos (efectivo, tarjeta, transferencia, pago movil).
3. **Sin push notifications para cobro**: La factura se escribe en Firestore y el cajero la ve automaticamente en el web POS.
4. **waiterOrderStore sin persistencia**: Es de sesion, se pierde al cerrar la app. El cartStore del cliente SI tiene persistencia.
5. **Compatibilidad de campos**: OrderItem tiene campos duplicados (productName/name, totalPrice/total) para que funcione en ambos sistemas.
6. **TablesScreen compartido**: El mismo componente detecta si es cajero o mesonero y navega a la pantalla de crear orden correspondiente.
7. **Cajero ve todas las zonas**: `subscribeToAllZoneOrders()` no filtra por userId, a diferencia del mesonero que solo ve las suyas.
8. **Ciclos de caja independientes**: Cada cajero tiene sus propios ciclos. Puede haber multiples ciclos abiertos/cerrados por dia por diferentes usuarios.
9. **Cargo de servicio condicional**: En CashierCreateOrderScreen, el 10% de servicio solo se aplica si se asigna un mesonero a la orden.
10. **Campos de mesa duales**: Las mesas usan `status` (mobile) e `isAvailable` (web POS). Al liberar mesas se deben actualizar ambos campos.
