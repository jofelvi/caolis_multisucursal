import { api } from './api/apiClient';
import { on as onSocket } from './api/socketClient';
import { toSafeDate } from './dateUtils';
import {
  Order,
  OrderItem,
  CartItem,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  ZoneSectorEnum,
  GpsCoordinates,
} from '../types';
import { waiterAssignmentService } from './waiterAssignmentService';
import { chatService } from './chatService';

type Unsubscribe = () => void;

interface RawOrderItem {
  productId?: string;
  productName?: string;
  name?: string;
  quantity?: number;
  unitPrice?: number;
  price?: number;
  totalPrice?: number;
  total?: number;
  notes?: string | null;
  deliveredQty?: number;
  sentQty?: number;
  station?: 'KITCHEN' | 'BAR' | null;
}

interface RawOrder {
  id?: string;
  _id?: string;
  customerId?: string;
  customerName?: string;
  userId?: string;
  orderType?: OrderTypeEnum;
  items?: RawOrderItem[];
  status: OrderStatusEnum;
  paymentStatus: PaymentStatusEnum;
  paymentMethod?: PaymentMethodEnum;
  subtotal?: number;
  tax?: number;
  serviceCharge?: number;
  total?: number;
  tableId?: string | null;
  tableName?: string | null;
  notes?: string | null;
  waiterId?: string | null;
  waiterName?: string | null;
  sector?: ZoneSectorEnum | null;
  customerLocation?: GpsCoordinates | null;
  createdAt?: string;
  updatedAt?: string;
}

function normalizeItem(item: RawOrderItem): OrderItem {
  const quantity = item.quantity ?? 1;
  const unitPrice = item.unitPrice ?? item.price ?? 0;
  return {
    productId: item.productId ?? '',
    productName: item.productName ?? item.name ?? '',
    quantity,
    unitPrice,
    totalPrice: item.totalPrice ?? item.total ?? unitPrice * quantity,
    notes: item.notes ?? null,
    deliveredQty: item.deliveredQty ?? 0,
    sentQty: item.sentQty,
    station: item.station ?? null,
  };
}

function normalizeOrder(raw: RawOrder): Order {
  return {
    id: String(raw.id ?? raw._id ?? ''),
    customerId: raw.customerId ?? '',
    customerName: raw.customerName,
    userId: raw.userId,
    orderType: raw.orderType,
    items: (raw.items ?? []).map(normalizeItem),
    status: raw.status,
    paymentStatus: raw.paymentStatus,
    paymentMethod: raw.paymentMethod,
    subtotal: raw.subtotal ?? 0,
    tax: raw.tax,
    serviceCharge: raw.serviceCharge,
    total: raw.total ?? 0,
    tableId: raw.tableId ?? null,
    tableName: raw.tableName ?? null,
    notes: raw.notes ?? null,
    additionalNotes: (raw as { additionalNotes?: unknown[] }).additionalNotes as Order['additionalNotes'] ?? null,
    isDeleted: (raw as { isDeleted?: boolean }).isDeleted ?? false,
    waiterId: raw.waiterId ?? null,
    waiterName: raw.waiterName ?? null,
    sector: raw.sector ?? null,
    customerLocation: raw.customerLocation ?? null,
    createdAt: toSafeDate(raw.createdAt),
    updatedAt: toSafeDate(raw.updatedAt),
  };
}

/**
 * Se suscribe a los eventos de WebSocket para órdenes y filtra según un predicado.
 * Devuelve cleanup fn.
 */
function subscribeOrdersFiltered(
  filterPath: string,
  params: Record<string, string | undefined>,
  predicate: (order: Order) => boolean,
  callback: (orders: Order[]) => void,
  sortDescByCreatedAt = true,
): Unsubscribe {
  let cache = new Map<string, Order>();
  let cancelled = false;
  const offs: Unsubscribe[] = [];

  // Los eventos WebSocket (`order:created`/`order:updated`) son broadcast
  // a todos los clientes sin filtro. Si no replicamos los `params` del
  // lado cliente, un mesonero puede ver ordenes ajenas cuyo evento llegue
  // al socket. Tambien maneja el caso de traspaso: si una orden cambia
  // y ya no coincide con los params, hay que sacarla del cache.
  const matchesParams = (order: Order): boolean => {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue;
      const field = (order as unknown as Record<string, unknown>)[key];
      if (String(field ?? '') !== String(value)) return false;
    }
    return true;
  };

  const emit = () => {
    if (cancelled) return;
    let list = Array.from(cache.values()).filter(predicate);
    if (sortDescByCreatedAt) {
      list = list.sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
      );
    }
    callback(list);
  };

  void (async () => {
    // snapshot inicial
    try {
      const list = await api.get<RawOrder[]>(filterPath, params);
      cache = new Map(list.map(normalizeOrder).map((o) => [o.id, o]));
      emit();
    } catch (err) {
      console.error('subscribeOrdersFiltered initial fetch error:', err);
    }

    if (cancelled) return;

    const upsert = (raw: RawOrder) => {
      const o = normalizeOrder(raw);
      if (!matchesParams(o)) {
        // Orden no pertenece al scope actual: si estaba en cache (p. ej.
        // por un traspaso previo) hay que retirarla para que desaparezca
        // de la UI del mesonero que ya no la tiene asignada.
        if (cache.delete(o.id)) emit();
        return;
      }
      cache.set(o.id, o);
      emit();
    };

    try {
      offs.push(await onSocket<RawOrder>('order:created', upsert));
      offs.push(await onSocket<RawOrder>('order:updated', upsert));
      offs.push(
        await onSocket<{ id: string }>('order:deleted', (payload) => {
          if (cache.delete(payload.id)) emit();
        }),
      );
    } catch (err) {
      console.error('subscribeOrdersFiltered socket error:', err);
    }
  })();

  return () => {
    cancelled = true;
    offs.forEach((off) => off());
  };
}

const ACTIVE_STATUSES: OrderStatusEnum[] = [
  OrderStatusEnum.PENDING,
  OrderStatusEnum.IN_PROGRESS,
  OrderStatusEnum.READY,
];

const WAITER_STATUSES: OrderStatusEnum[] = [...ACTIVE_STATUSES, OrderStatusEnum.DELIVERED];

export const orderService = {
  async createOrder(
    customerId: string,
    customerName: string,
    items: OrderItem[],
    paymentMethod: PaymentMethodEnum,
    tableId?: string,
    tableName?: string,
    notes?: string,
    sector?: ZoneSectorEnum,
    customerLocation?: GpsCoordinates,
  ): Promise<{ orderId: string; waiterId: string | null; waiterName: string | null }> {
    const subtotal = items.reduce((sum, item) => sum + item.totalPrice, 0);

    let waiterId: string | null = null;
    let waiterName: string | null = null;
    let serviceCharge = 0;

    try {
      const assignment = await waiterAssignmentService.assignWaiter();
      if (assignment) {
        waiterId = assignment.waiterId;
        waiterName = assignment.waiterName;
        serviceCharge = subtotal * 0.1;
      }
    } catch (error) {
      console.error('Error asignando mesonero:', error);
    }

    const total = subtotal + serviceCharge;

    const payload = {
      customerId,
      customerName,
      items,
      status: OrderStatusEnum.PENDING,
      paymentStatus: PaymentStatusEnum.PENDING,
      paymentMethod,
      orderType: sector ? OrderTypeEnum.Zone : undefined,
      subtotal,
      serviceCharge: serviceCharge > 0 ? serviceCharge : null,
      total,
      tableId: tableId ?? null,
      tableName: tableName ?? null,
      notes: notes ?? null,
      waiterId,
      waiterName,
      sector: sector ?? null,
      customerLocation: customerLocation ?? null,
    };

    const created = await api.post<RawOrder>('/api/orders', payload);
    const orderId = String(created.id ?? created._id ?? '');

    if (waiterId && waiterName) {
      try {
        await chatService.createChat(orderId, customerId, customerName, waiterId, waiterName);
      } catch (error) {
        console.error('Error creando chat:', error);
      }
    }

    return { orderId, waiterId, waiterName };
  },

  async createWaiterOrder(
    userId: string,
    items: CartItem[],
    tableId?: string,
    tableName?: string,
    notes?: string,
    sector?: ZoneSectorEnum,
    isTakeaway?: boolean,
    waiterName?: string,
    customerAlias?: string,
    associateNumber?: string,
    customer?: { id: string; name: string } | null,
  ): Promise<string> {
    const now = new Date().toISOString();
    const orderItems = items.map((cartItem) => {
      // Pack products (tobos, cajas): expandir a unidades individuales.
      // cartItem.quantity = nro de packs (ej: 1 tobo)
      // cartItem.presentationQty = unidades por pack (ej: 12)
      const packSize = cartItem.presentationQty ?? 0;
      const isPack = packSize > 0;
      const expandedQty = isPack ? cartItem.quantity * packSize : cartItem.quantity;
      const unitPrice = isPack
        ? cartItem.product.price / packSize
        : cartItem.product.price;
      const totalPrice = cartItem.product.price * cartItem.quantity;
      return {
        productId: cartItem.product.id,
        productName: cartItem.product.name,
        name: cartItem.product.name,
        quantity: expandedQty,
        unitPrice,
        totalPrice,
        total: totalPrice,
        notes: cartItem.notes ?? null,
        station: cartItem.product.station ?? null,
        sentQty: expandedQty,
        addedAt: now,
        quantityLog: [{ qty: expandedQty, at: now }],
        ...(isPack ? { presentationQty: packSize } : {}),
      };
    });

    const subtotal = orderItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const serviceCharge = subtotal * 0.1;

    const payload = {
      customerId: customer?.id ?? userId,
      customerName: customer?.name ?? 'Mesonero',
      userId,
      waiterId: userId,
      waiterName: waiterName ?? null,
      orderType: isTakeaway
        ? OrderTypeEnum.Takeaway
        : sector
          ? OrderTypeEnum.Zone
          : OrderTypeEnum.DineIn,
      items: orderItems,
      status: OrderStatusEnum.PENDING,
      paymentStatus: PaymentStatusEnum.PENDING,
      paymentMethod: PaymentMethodEnum.PENDING,
      subtotal,
      serviceCharge,
      total: subtotal + serviceCharge,
      tableId: tableId ?? null,
      tableName: tableName ?? null,
      sector: sector ?? null,
      customerAlias: customer?.name ?? customerAlias ?? null,
      associateNumber: associateNumber ?? null,
      notes: notes ?? null,
    };

    const created = await api.post<RawOrder>('/api/orders', payload);
    return String(created.id ?? created._id ?? '');
  },

  async createCashierOrder(
    cashierUserId: string,
    items: CartItem[],
    options: {
      tableId?: string;
      tableName?: string;
      notes?: string;
      sector?: ZoneSectorEnum;
      waiterId?: string;
      waiterName?: string;
      isTakeaway?: boolean;
    },
  ): Promise<string> {
    const now = new Date().toISOString();
    const orderItems = items.map((cartItem) => {
      const packSize = cartItem.presentationQty ?? 0;
      const isPack = packSize > 0;
      const expandedQty = isPack ? cartItem.quantity * packSize : cartItem.quantity;
      const unitPrice = isPack ? cartItem.product.price / packSize : cartItem.product.price;
      const totalPrice = cartItem.product.price * cartItem.quantity;
      return {
        productId: cartItem.product.id,
        productName: cartItem.product.name,
        name: cartItem.product.name,
        quantity: expandedQty,
        unitPrice,
        totalPrice,
        total: totalPrice,
        notes: cartItem.notes ?? null,
        station: cartItem.product.station ?? null,
        sentQty: expandedQty,
        addedAt: now,
        quantityLog: [{ qty: expandedQty, at: now }],
        ...(isPack ? { presentationQty: packSize } : {}),
      };
    });

    const subtotal = orderItems.reduce((sum, item) => sum + item.totalPrice, 0);
    const hasWaiter = !!options.waiterId;
    const serviceCharge = hasWaiter ? subtotal * 0.1 : 0;

    const payload = {
      customerId: cashierUserId,
      customerName: 'Cajero',
      userId: cashierUserId,
      waiterId: options.waiterId ?? cashierUserId,
      waiterName: options.waiterName ?? null,
      orderType: options.isTakeaway
        ? OrderTypeEnum.Takeaway
        : options.sector
          ? OrderTypeEnum.Zone
          : OrderTypeEnum.DineIn,
      items: orderItems,
      status: OrderStatusEnum.PENDING,
      paymentStatus: PaymentStatusEnum.PENDING,
      paymentMethod: PaymentMethodEnum.PENDING,
      subtotal,
      serviceCharge: serviceCharge > 0 ? serviceCharge : null,
      total: subtotal + serviceCharge,
      tableId: options.tableId ?? null,
      tableName: options.tableName ?? null,
      sector: options.sector ?? null,
      notes: options.notes ?? null,
    };

    const created = await api.post<RawOrder>('/api/orders', payload);
    return String(created.id ?? created._id ?? '');
  },

  async getCustomerOrders(customerId: string): Promise<Order[]> {
    const list = await api.get<RawOrder[]>('/api/orders', { customerId });
    return list
      .map(normalizeOrder)
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  },

  async getWaiterOrders(userId: string): Promise<Order[]> {
    const list = await api.get<RawOrder[]>('/api/orders', { waiterId: userId });
    return list
      .map(normalizeOrder)
      .filter((o) => WAITER_STATUSES.includes(o.status))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  },

  /**
   * Devuelve las ordenes activas (PENDING/IN_PROGRESS/READY) de una mesa.
   * Se usa para detectar colision al intentar crear orden en mesa ocupada
   * por otro mesonero (abrir la existente en vez de fallar).
   */
  async getActiveOrdersByTable(tableId: string): Promise<Order[]> {
    const list = await api.get<RawOrder[]>('/api/orders', {
      tableId,
      active: 'true',
    });
    return list.map(normalizeOrder);
  },

  subscribeToOrder(
    orderId: string,
    callback: (order: Order | null) => void,
  ): Unsubscribe {
    let cancelled = false;
    const offs: Unsubscribe[] = [];
    let previousWaiterId: string | null | undefined = undefined;

    const handleUpdate = async (raw: RawOrder) => {
      if (cancelled) return;
      const id = String(raw.id ?? raw._id ?? '');
      if (id !== orderId) return;
      const order = normalizeOrder(raw);

      if (order.waiterId && previousWaiterId === null && order.customerName) {
        try {
          await chatService.createChat(
            orderId,
            order.customerId,
            order.customerName ?? 'Cliente',
            order.waiterId,
            order.waiterName ?? 'Mesonero',
          );
        } catch {
          // Chat ya existe o error — no bloquear
        }
      }
      previousWaiterId = order.waiterId ?? null;
      callback(order);
    };

    void (async () => {
      // snapshot inicial
      try {
        const raw = await api.get<RawOrder>(`/api/orders/${orderId}`);
        await handleUpdate(raw);
      } catch {
        callback(null);
      }

      if (cancelled) return;

      try {
        offs.push(await onSocket<RawOrder>('order:created', handleUpdate));
        offs.push(await onSocket<RawOrder>('order:updated', handleUpdate));
        offs.push(
          await onSocket<{ id: string }>('order:deleted', (payload) => {
            if (payload.id === orderId) callback(null);
          }),
        );
      } catch (err) {
        console.error('subscribeToOrder socket error:', err);
      }
    })();

    return () => {
      cancelled = true;
      offs.forEach((off) => off());
    };
  },

  subscribeToActiveOrders(
    customerId: string,
    callback: (orders: Order[]) => void,
  ): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      { customerId },
      (o) => ACTIVE_STATUSES.includes(o.status),
      callback,
    );
  },

  subscribeToWaiterActiveOrders(
    userId: string,
    callback: (orders: Order[]) => void,
  ): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      { waiterId: userId },
      (o) => WAITER_STATUSES.includes(o.status),
      callback,
    );
  },

  subscribeToZoneOrders(
    userId: string,
    callback: (orders: Order[]) => void,
  ): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      { waiterId: userId },
      (o) => !!o.sector,
      callback,
    );
  },

  subscribeToAllZoneOrders(callback: (orders: Order[]) => void): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      {},
      (o) => !!o.sector,
      callback,
    );
  },

  // Para las pantallas de Cocina y Barra: ordenes activas (no pagadas, no
  // canceladas) sin filtrar por mesonero. La pantalla luego filtra los items
  // por estacion (KITCHEN o BAR) y deliveredQty < quantity.
  subscribeToActiveOrdersForStation(
    callback: (orders: Order[]) => void,
  ): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      { active: 'true' },
      (o) => ACTIVE_STATUSES.includes(o.status) || o.status === OrderStatusEnum.DELIVERED,
      callback,
    );
  },

  async addItemsToOrder(
    orderId: string,
    _existingItems: OrderItem[],
    newCartItems: CartItem[],
    additionalNotes?: string,
  ): Promise<void> {
    const nowAdd = new Date().toISOString();
    const newOrderItems = newCartItems.map((cartItem) => ({
      productId: cartItem.product.id,
      productName: cartItem.product.name,
      name: cartItem.product.name,
      quantity: cartItem.quantity,
      unitPrice: cartItem.product.price,
      price: cartItem.product.price,
      totalPrice: cartItem.product.price * cartItem.quantity,
      total: cartItem.product.price * cartItem.quantity,
      notes: cartItem.notes ?? null,
      deliveredQty: 0,
      sentQty: cartItem.quantity,
      station: cartItem.product.station ?? null,
      addedAt: nowAdd,
      quantityLog: [{ qty: cartItem.quantity, at: nowAdd }],
    }));

    // CRITICO: leer SIEMPRE los items actuales del backend, no del parametro.
    // Si el caller pasa una version stale (route params congelados al entrar a
    // la pantalla, estado local desactualizado, etc.) y mergeamos sobre eso,
    // los items que se agregaron desde otros caminos se pierden al guardar
    // (PATCH replace del array). Bug Mesa 16 1-may-2026.
    const current = await api.get<RawOrder>(`/api/orders/${orderId}`);
    const freshExistingItems = (current.items ?? []) as OrderItem[];

    const deliveredLines: Record<string, unknown>[] = [];
    const pendingLines: { key: string; entry: Record<string, unknown> }[] = [];

    for (const item of freshExistingItems) {
      const delivered = item.deliveredQty ?? 0;
      // El backend persiste el campo como `name` (schema OrderItem). El cliente
      // viejo enviaba `productName` y el web POS usaba ambos. Al leer fresh del
      // backend, debemos usar `name` como fuente principal con fallback a
      // `productName` por si llega de un cache mixto.
      const itemAny = item as unknown as { name?: string; productName?: string };
      const itemName = itemAny.name ?? itemAny.productName ?? '';
      const entry: Record<string, unknown> = {
        productId: item.productId,
        productName: itemName,
        name: itemName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        price: item.unitPrice,
        totalPrice: item.unitPrice * item.quantity,
        total: item.unitPrice * item.quantity,
        notes: item.notes ?? null,
        deliveredQty: delivered,
        sentQty: item.sentQty ?? item.quantity,
        station: item.station ?? null,
      };
      if (delivered > 0) deliveredLines.push(entry);
      else pendingLines.push({ key: item.productId, entry });
    }

    for (const item of newOrderItems) {
      const matchIdx = pendingLines.findIndex((p) => p.key === item.productId);
      if (matchIdx !== -1) {
        const existing = pendingLines[matchIdx].entry;
        const newQty = (existing.quantity as number) + item.quantity;
        const unitPrice = existing.unitPrice as number;
        const existingNotes = existing.notes as string | null;
        const newNotes = item.notes as string | null;
        const existingLog = (existing.quantityLog as Array<{ qty: number; at: string }>) || [];
        existingLog.push({ qty: newQty, at: nowAdd });
        pendingLines[matchIdx].entry = {
          ...existing,
          quantity: newQty,
          totalPrice: unitPrice * newQty,
          total: unitPrice * newQty,
          deliveredQty: 0,
          sentQty: (existing.sentQty as number) ?? 0,
          notes:
            existingNotes && newNotes
              ? `${existingNotes} | ${newNotes}`
              : newNotes || existingNotes,
          quantityLog: existingLog,
        };
      } else {
        pendingLines.push({ key: item.productId, entry: item });
      }
    }

    const mergedItems = [...deliveredLines, ...pendingLines.map((p) => p.entry)];

    // Reutilizamos el `current` ya leido arriba — preserva serviceCharge y notas
    // y evita un segundo round-trip al backend.
    const currentServiceCharge = current.serviceCharge ?? null;
    const currentNotes = current.notes ?? null;

    const subtotal = mergedItems.reduce(
      (sum, item) => sum + ((item.totalPrice as number) ?? 0),
      0,
    );
    const serviceCharge =
      currentServiceCharge != null && currentServiceCharge > 0 ? subtotal * 0.1 : 0;
    const total = subtotal + serviceCharge;

    const updateData: Record<string, unknown> = {
      items: mergedItems,
      subtotal,
      serviceCharge: serviceCharge > 0 ? serviceCharge : null,
      total,
    };

    if (additionalNotes) {
      updateData.notes = currentNotes
        ? `${currentNotes} | ${additionalNotes}`
        : additionalNotes;
    }

    await this.updateOrder(orderId, updateData);
  },

  async updateOrderItems(orderId: string, items: OrderItem[]): Promise<void> {
    const apiItems = items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      name: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      price: item.unitPrice,
      totalPrice: item.totalPrice,
      total: item.totalPrice,
      notes: item.notes ?? null,
      deliveredQty: item.deliveredQty ?? 0,
      station: item.station ?? null,
    }));
    await this.updateOrder(orderId, { items: apiItems });
  },

  async updateOrder(orderId: string, data: Partial<Record<string, unknown>>): Promise<void> {
    await api.patch(`/api/orders/${orderId}`, data);
  },

  async addAdditionalNote(
    orderId: string,
    text: string,
    authorId?: string,
    authorName?: string,
  ): Promise<void> {
    await api.post(`/api/orders/${orderId}/additional-notes`, {
      text,
      authorId,
      authorName,
    });
  },

  async cancelOrderWithPin(
    orderId: string,
    pin: string,
    reason: string | undefined,
    userId: string | undefined,
    userName: string | undefined,
  ): Promise<{ success: boolean; validatedBy?: string }> {
    return api.patch(`/api/orders/${orderId}/cancel`, {
      pin,
      reason,
      userId,
      userName,
    });
  },

  subscribeToOrdersPendingPayment(callback: (orders: Order[]) => void): Unsubscribe {
    return subscribeOrdersFiltered(
      '/api/orders',
      {},
      (o) =>
        (o.paymentStatus === PaymentStatusEnum.PENDING_VERIFICATION ||
          o.paymentStatus === PaymentStatusEnum.PENDING ||
          o.paymentStatus === PaymentStatusEnum.PARTIAL) &&
        o.status !== OrderStatusEnum.CANCELLED &&
        o.status !== OrderStatusEnum.PAID,
      callback,
    );
  },

  async getOrderById(orderId: string): Promise<Order | null> {
    try {
      const raw = await api.get<RawOrder>(`/api/orders/${orderId}`);
      return normalizeOrder(raw);
    } catch {
      return null;
    }
  },
};
