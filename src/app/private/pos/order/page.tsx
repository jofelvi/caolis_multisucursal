// app/private/pos/order/page.tsx
'use client';

import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Product } from '@/modelTypes/product';
import { Customer } from '@/modelTypes/customer';
import { OrderFormValues, orderSchema } from '@/shared/schemas/orderSchema';
import {
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentStatusEnum,
  TableStatusEnum,
  UserRoleEnum,
} from '@/shared';
import { ProductCustomization } from '@/modelTypes/orderItem';
import {
  useTable,
  useUpdateTable,
  useReleaseTable,
  heartbeatTable,
} from '@/hooks/useTables';
import {
  useOrder,
  useCreateOrder,
  useUpdateOrder,
  useActiveOrderByTable,
} from '@/hooks/useOrders';
import { useProducts } from '@/hooks/useProducts';
import { useUsers } from '@/hooks/useUsers';
import { Order } from '@/modelTypes/order';
import { Button } from '@/components/shared/button/Button';
import ProductSelector from '@/features/pos/ProductSelector';
import OrderSummary from '@/features/pos/OrderSummary';
import Loader from '@/components/shared/Loader/Loader';
import { useSession } from 'next-auth/react';
import {
  ChevronLeft,
  AlertTriangle,
  Save,
  CreditCard,
  Search,
  MapPin,
  UserCheck,
  UserPlus,
  ChevronDown,
  X,
  Printer,
  ChefHat,
  User2,
  Hash,
  MessageSquareText,
  RotateCcw,
} from 'lucide-react';
import Modal from '@/shared/ui/modal';
import { Input } from '@/components/shared/input/input';
import { useToast } from '@/components/hooks/useToast';
import {
  checkPrintService,
  printComanda,
} from '@/features/pos/services/thermalPrintService';
import {
  applyPrintAttemptToItems,
  recordPrintAttempt,
} from '@/shared/utils/recordPrintAttempt';
import { classifyPrintError } from '@/shared/utils/printAudit';
import { generateOrderNumber } from '@/shared/utils/orderNumber';
import { PrintAttemptStatus } from '@/modelTypes/orderItem';


export default function OrderPage() {
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const toast = useToast();
  const tableId = searchParams.get('tableId');
  const orderId = searchParams.get('orderId');
  const waiterId = searchParams.get('waiterId');
  const router = useRouter();

  const sessionRole = (session?.user as any)?.role as string | undefined;
  const isWaiter = sessionRole === 'waiter';

  // React Query hooks for tables, orders, products, and employees
  const { data: tableData } = useTable(tableId || '');
  const { data: orderData } = useOrder(orderId || '');
  const { data: activeOrderByTableData } = useActiveOrderByTable(tableId || '');
  const { data: productsData = [] } = useProducts();
  const { data: usersData = [] } = useUsers();
  const updateTable = useUpdateTable();
  const releaseTable = useReleaseTable();
  const createOrder = useCreateOrder();
  const updateOrder = useUpdateOrder();

  // Tracking de reserva: si el usuario sale sin crear orden, liberamos la mesa.
  const orderCreatedRef = useRef(false);

  const currentUserId = (session?.user as any)?.id as string | undefined;

  // Heartbeat + release cuando hay tableId sin orderId (modo crear orden).
  // Si orderId viene en la URL, la mesa ya tiene orden y no aplica.
  useEffect(() => {
    if (!tableId || orderId) return;
    if (!currentUserId) return;

    void heartbeatTable(tableId, currentUserId);
    const iv = setInterval(() => {
      void heartbeatTable(tableId, currentUserId);
    }, 60_000);

    return () => {
      clearInterval(iv);
      if (!orderCreatedRef.current) {
        releaseTable.mutate({ tableId, waiterId: currentUserId });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId, orderId, currentUserId]);

  const [selectedWaiterId, setSelectedWaiterId] = useState<string | null>(
    // Si el que entra es waiter, se auto-asigna el mismo a la orden

    searchParams.get('waiterId') ??
      (isWaiter ? ((session?.user as any)?.id ?? null) : null),
  );
  const [waiterName, setWaiterName] = useState<string | null>(null);
  const [showWaiterDropdown, setShowWaiterDropdown] = useState(false);
  const waiterDropdownRef = useRef<HTMLDivElement>(null);
  const [_selectedCustomer, _setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  // Delivery: cuando no hay mesa, el usuario puede elegir entre Para Llevar y Delivery
  const [isDelivery, setIsDelivery] = useState(false);
  const loadedOrderIdRef = useRef<string | null>(null);
  const [isLoadingOrder, setIsLoadingOrder] = useState(false);
  const [isLookingUpMember, setIsLookingUpMember] = useState(false);

  // Waiters: users with WAITER role (active)
  const waiters = useMemo(() => {
    return usersData.filter(
      (u) => u.role === UserRoleEnum.WAITER && u.isActive !== false,
    );
  }, [usersData]);

  // Estados para confirmación de eliminación
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    index: number;
    name: string;
  } | null>(null);

  // Estado para búsqueda de productos (elevado al padre)
  const [searchTerm, setSearchTerm] = useState('');

  // Nombre real de la mesa (cargado desde Firestore)
  const [tableName, setTableName] = useState<string | null>(null);

  // Estado del servicio de impresión
  const [isPrintServiceAvailable, setIsPrintServiceAvailable] = useState(false);
  const [isPrintingComanda, setIsPrintingComanda] = useState(false);

  const {
    handleSubmit,
    setValue,
    watch,
    reset,
    formState,
    control,
    getValues,
    register,
  } = useForm<OrderFormValues>({
    resolver: yupResolver(orderSchema),
    defaultValues: {
      tableId: tableId || null,
      waiterId: waiterId || null,
      customerAlias: null,
      associateNumber: null,
      sector: null,
      customerId: null,
      status: OrderStatusEnum.PENDING,
      items: [],
      subtotal: 0,
      serviceCharge: 0,
      tax: 0,
      total: 0,
      paymentMethod: null,
      paymentStatus: PaymentStatusEnum.PENDING,
      notes: '',
    },
  });

  // Log de errores de validacion (solo en desarrollo)
  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production' &&
      Object.keys(formState.errors).length > 0
    ) {
      console.error('Errores de validacion del formulario:', formState.errors);
    }
  }, [formState.errors]);

  // Nota: los watch de items/subtotal/tax/total/notes viven dentro de
  // <OrderFooterSection> (ver al final de este archivo) para aislar los
  // re-renders. Cuando el padre se subscribia a los 5 watch, cada tecla
  // disparaba re-render del arbol completo y bloqueaba las soft navs de
  // Next router. Los handlers siguen leyendo con getValues().

  // Cargar nombre de la mesa cuando hay tableId
  useEffect(() => {
    if (tableData?.name) {
      setTableName(tableData.name);
    }
  }, [tableData?.name]);

  // Sincronizar nombre y form cuando cambia el mesonero seleccionado
  useEffect(() => {
    if (selectedWaiterId && waiters.length > 0) {
      const waiter = waiters.find((w) => w.id === selectedWaiterId);
      setWaiterName(waiter?.name ?? null);
    } else if (!selectedWaiterId) {
      setWaiterName(null);
    }
    
    if (getValues('waiterId') !== selectedWaiterId) {
      setValue('waiterId', selectedWaiterId);
    }
  }, [selectedWaiterId, waiters, setValue, getValues]);

  // Cerrar dropdown al hacer clic fuera. Solo registramos el listener
  // cuando el dropdown esta abierto — de lo contrario, cada click en la
  // pagina (incluidos los <Link> del sidebar) dispara un setState que
  // interfiere con la startTransition del router y bloquea la soft
  // navigation.
  useEffect(() => {
    if (!showWaiterDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        waiterDropdownRef.current &&
        !waiterDropdownRef.current.contains(e.target as Node)
      ) {
        setShowWaiterDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showWaiterDropdown]);

  // Verifica disponibilidad del servicio de impresion local.
  useEffect(() => {
    void checkPrintService().then(setIsPrintServiceAvailable);
  }, []);

  // Carga una orden existente si se provee orderId o si la mesa tiene una orden activa
  useEffect(() => {
    const loadExistingOrder = async () => {
      if (!orderId && !tableId) return;

      try {
        let order: Order | null = null;

        if (orderId && orderData) {
          const activeStatuses: OrderStatusEnum[] = [
            OrderStatusEnum.PENDING,
            OrderStatusEnum.IN_PROGRESS,
            OrderStatusEnum.READY,
          ];
          if (activeStatuses.includes(orderData.status)) {
            order = orderData;
          }
        } else if (tableId && activeOrderByTableData) {
          order = activeOrderByTableData;
        }

        // Evitar reset() si ya cargamos este mismo order.id (previene churn al refetchear).
        // Salir ANTES de tocar setIsLoadingOrder para no disparar re-renders en el
        // arbol viejo durante las soft navigations del router.
        if (order && loadedOrderIdRef.current === order.id) {
          return;
        }

        setIsLoadingOrder(true);
        if (order) {
          loadedOrderIdRef.current = order.id;
          setExistingOrder(order);
          if (order.waiterId) setSelectedWaiterId(order.waiterId);
          reset({
            tableId: order.tableId || null,
            waiterId: order.waiterId || searchParams.get('waiterId') || null,
            customerAlias: order.customerAlias || null,
            associateNumber: order.associateNumber || null,
            sector: null,
            customerId: order.customerId || null,
            status: order.status,
            items: order.items.map((item) => ({
              ...item,
              name: item.name || item.productName || '',
              unitPrice:
                item.unitPrice ||
                (item.quantity
                  ? (item.total || item.totalPrice || 0) / item.quantity
                  : 0),
              total:
                item.total ||
                item.totalPrice ||
                item.quantity * item.unitPrice ||
                0,
              notes: item.notes ?? null,
            })),
            subtotal: order.subtotal,
            serviceCharge: order.serviceCharge || 0,
            tax: order.tax,
            total: order.total,
            paymentMethod: order.paymentMethod || null,
            paymentStatus: order.paymentStatus || PaymentStatusEnum.PENDING,
            notes: order.notes || '',
          });
        }
      } catch {
        // console.error('Error loading existing order:', error);
      } finally {
        setIsLoadingOrder(false);
      }
    };

    void loadExistingOrder();
    // Dependemos de orderData?.id (primitiva), no del objeto orderData: React
    // Query puede emitir una nueva referencia del objeto aunque los datos sean
    // iguales, disparando este effect innecesariamente y bloqueando la
    // soft navigation del sidebar con reset()/setState pesados.
    // searchParams tampoco entra: son valores iniciales del URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, tableId, orderData?.id, activeOrderByTableData?.id, reset]);

  // Recalcula los totales cada vez que el array de `items` cambia.
  // Usamos watch().subscribe() en lugar de useWatch o watch(name) a nivel
  // de render: la subscripcion corre efectos sin re-renderizar el padre,
  // que es lo que mantiene el router libre para procesar soft navigations.
  useEffect(() => {
    const subscription = watch((_, info) => {
      if (info.name && info.name !== 'items') return;
      const values = getValues();
      const itemsNow = values.items ?? [];
      const newSubtotal = itemsNow.reduce(
        (sum, item) =>
          sum + (item.total || item.quantity * item.unitPrice || 0),
        0,
      );
      const hasService = !!selectedWaiterId;
      const newServiceCharge = hasService ? newSubtotal * 0.1 : 0;
      const newTotal = newSubtotal + newServiceCharge;
      
      if (getValues('subtotal') !== newSubtotal) setValue('subtotal', newSubtotal);
      if (getValues('serviceCharge') !== newServiceCharge) setValue('serviceCharge', newServiceCharge);
      if (getValues('tax') !== 0) setValue('tax', 0);
      if (getValues('total') !== newTotal) setValue('total', newTotal);
    });
    // Ejecutar una vez al mount/cambio de waiter para reflejar el estado actual.
    const values = getValues();
    const itemsNow = values.items ?? [];
    const newSubtotal = itemsNow.reduce(
      (sum, item) => sum + (item.total || item.quantity * item.unitPrice || 0),
      0,
    );
    const hasService = !!selectedWaiterId;
    const newServiceCharge = hasService ? newSubtotal * 0.1 : 0;
    const newTotal = newSubtotal + newServiceCharge;
    
    if (getValues('subtotal') !== newSubtotal) setValue('subtotal', newSubtotal);
    if (getValues('serviceCharge') !== newServiceCharge) setValue('serviceCharge', newServiceCharge);
    if (getValues('tax') !== 0) setValue('tax', 0);
    if (getValues('total') !== newTotal) setValue('total', newTotal);

    return () => subscription.unsubscribe();
  }, [watch, getValues, setValue, selectedWaiterId]);

  const handleAddProduct = useCallback(
    (product: Product, customization?: ProductCustomization) => {
      const currentItems = getValues('items');
      const customizationPrice = customization?.customizationPrice || 0;
      const finalPrice = product.price + customizationPrice;

      if (customization) {
        const now = new Date().toISOString();
        const newItem = {
          productId: product.id,
          name: product.name,
          quantity: 1,
          unitPrice: finalPrice,
          total: finalPrice,
          notes: '',
          customizations: customization,
          station: product.station ?? null,
          addedAt: now,
          addedBy: session?.user.id ?? null,
          quantityLog: [{ qty: 1, at: now }],
        };
        setValue('items', [...currentItems, newItem]);
      } else {
        const existingItemIndex = currentItems.findIndex(
          (item) => item.productId === product.id && !item.customizations,
        );

        if (existingItemIndex >= 0) {
          const updatedItems = [...currentItems];
          updatedItems[existingItemIndex].quantity += 1;
          updatedItems[existingItemIndex].total =
            updatedItems[existingItemIndex].quantity *
            updatedItems[existingItemIndex].unitPrice;
          const log = updatedItems[existingItemIndex].quantityLog || [];
          log.push({
            qty: updatedItems[existingItemIndex].quantity,
            at: new Date().toISOString(),
          });
          updatedItems[existingItemIndex].quantityLog = log;
          setValue('items', updatedItems);
        } else {
          const now2 = new Date().toISOString();
          const newItem = {
            productId: product.id,
            name: product.name,
            quantity: 1,
            unitPrice: product.price,
            total: product.price,
            notes: '',
            customizations: null,
            station: product.station ?? null,
            addedAt: now2,
            addedBy: session?.user.id ?? null,
            quantityLog: [{ qty: 1, at: now2 }],
          };
          setValue('items', [...currentItems, newItem]);
        }
      }
    },
    [watch, setValue, session],
  );

  const handleRemoveItem = useCallback(
    (e: React.MouseEvent, index: number) => {
      e.preventDefault();
      e.stopPropagation();
      const currentItems = getValues('items');
      const item = currentItems[index];

      if (item) {
        setItemToDelete({ index, name: item.name });
        setShowDeleteConfirm(true);
      }
    },
    [watch],
  );

  const confirmDeleteItem = useCallback(() => {
    if (itemToDelete) {
      const currentItems = getValues('items');
      const newItems = currentItems.filter((_, i) => i !== itemToDelete.index);
      setValue('items', newItems);

      toast.success({
        title: 'Producto eliminado',
        description: `${itemToDelete.name} ha sido eliminado de la orden`,
      });
    }

    setShowDeleteConfirm(false);
    setItemToDelete(null);
  }, [itemToDelete, watch, setValue, toast]);

  const cancelDeleteItem = useCallback(() => {
    setShowDeleteConfirm(false);
    setItemToDelete(null);
  }, []);

  // Busca un socio por N° accion y autocompleta el alias con el nombre.
  // Acepta el numero con o sin padding (ej: 4 o 00004) y lo normaliza a 5 digitos.
  const handleLookupMember = useCallback(async () => {
    const raw = (getValues('associateNumber') || '').trim();
    if (!raw || !/^\d+$/.test(raw)) return;

    // Normalizar a 5 digitos con padding
    const paddedAction = raw.padStart(5, '0');

    // Actualizar el campo con el formato normalizado
    if (paddedAction !== raw) {
      setValue('associateNumber', paddedAction);
    }

    setIsLookingUpMember(true);
    try {
      const res = await fetch(`/api/members/${paddedAction}`);
      const json = (await res.json()) as {
        success: boolean;
        member?: {
          accion: string;
          cedula: string;
          nombre: string;
          creditLimit: number;
          creditUsed: number;
          creditAvailable: number;
          creditMonthsPaid: number;
        };
        error?: string;
      };

      if (!res.ok || !json.success || !json.member) {
        toast.error({
          title: 'Socio no encontrado',
          description: `No existe el socio #${paddedAction}`,
        });
        return;
      }

      // Autocompletar el alias con el nombre del socio
      setValue('customerAlias', json.member.nombre);

      const { creditAvailable, creditMonthsPaid, nombre, cedula } = json.member;
      if (creditAvailable > 0) {
        toast.success({
          title: `Socio encontrado — Crédito: $${creditAvailable.toFixed(2)}`,
          description: `${nombre} (CI: ${cedula}) · ${creditMonthsPaid} mes(es) al día`,
        });
      } else {
        toast.success({
          title: 'Socio encontrado',
          description: `${nombre} (CI: ${cedula})`,
        });
      }
    } catch (err) {
      console.error('[lookupMember]', err);
      toast.error({
        title: 'Error',
        description: 'No se pudo buscar el socio',
      });
    } finally {
      setIsLookingUpMember(false);
    }
  }, [watch, setValue, toast]);

  const handleQuantityChange = useCallback(
    (index: number, newQuantity: number) => {
      if (newQuantity < 1) return;
      const currentItems = getValues('items');
      const updatedItems = [...currentItems];
      updatedItems[index].quantity = newQuantity;
      updatedItems[index].total = newQuantity * updatedItems[index].unitPrice;
      const log = updatedItems[index].quantityLog || [];
      log.push({ qty: newQuantity, at: new Date().toISOString() });
      updatedItems[index].quantityLog = log;
      setValue('items', updatedItems);
    },
    [watch, setValue],
  );

  const handleItemNotesChange = useCallback(
    (index: number, notes: string) => {
      const currentItems = getValues('items');
      const updatedItems = [...currentItems];
      updatedItems[index].notes = notes;
      setValue('items', updatedItems);
    },
    [watch, setValue],
  );

  const handleDeliveryChange = useCallback(
    async (itemIndex: number, newQty: number) => {
      const currentItems = getValues('items');
      const updatedItems = currentItems.map((item, i) =>
        i === itemIndex ? { ...item, deliveredQty: newQty } : item,
      );
      setValue('items', updatedItems);
      if (existingOrder) {
        try {
          await updateOrder.mutateAsync({
            id: existingOrder.id,
            data: {
              items: updatedItems,
              updatedAt: new Date(),
            },
          });
        } catch {
          // No bloquear UI si falla la actualización silenciosa
        }
      }
    },
    [watch, setValue, existingOrder, updateOrder],
  );

  const handlePrintComanda = useCallback(async () => {
    const currentItems = getValues('items');
    const newItems = currentItems.filter(
      (item) => item.quantity > (item.sentQty ?? 0),
    );

    if (newItems.length === 0) {
      toast.info({
        title: 'Sin ítems nuevos',
        description: 'Todo ya fue enviado a cocina',
      });
      return;
    }

    setIsPrintingComanda(true);
    const requestAt = new Date();
    let printStatus: PrintAttemptStatus = 'exception';
    let errorMessage: string | null = null;
    let via: 'local' | 'queue' | null = null;
    let serviceResponse: Record<string, unknown> | null = null;

    try {
      const currentNotes = getValues('notes') || null;
      const orderData = existingOrder
        ? { ...existingOrder, notes: currentNotes }
        : {
            id: `temp-${Date.now()}`,
            tableId: tableId,
            items: currentItems,
            status: getValues('status'),
            total: getValues('total'),
            subtotal: getValues('subtotal'),
            serviceCharge: getValues('serviceCharge'),
            tax: getValues('tax'),
            paymentMethod: getValues('paymentMethod'),
            paymentStatus: getValues('paymentStatus'),
            notes: currentNotes,
            waiterId: getValues('waiterId'),
            customerId: getValues('customerId'),
            customerAlias: getValues('customerAlias'),
            associateNumber: getValues('associateNumber'),
            sector: getValues('sector'),
            userId: session?.user.id ?? '',
            orderType: tableId ? 'dine-in' : 'takeaway',
            createdAt: new Date(),
            updatedAt: new Date(),
          };

      try {
        const result = await printComanda(
          orderData as Parameters<typeof printComanda>[0],
          newItems,
          {
            tableId,
            tableName,
            waiterName,
          },
        );
        via = (result as unknown as { via?: 'local' | 'queue' }).via ?? null;
        serviceResponse = result as unknown as Record<string, unknown>;

        if (result.success) {
          printStatus = via === 'queue' ? 'queued' : 'success';
        } else {
          printStatus = 'http_500';
          errorMessage = result.error ?? 'Error desconocido del print service';
        }
      } catch (err) {
        const classified = classifyPrintError(err);
        printStatus = classified.status;
        errorMessage = classified.message;
      }

      // Registrar el intento en audit trail (SIEMPRE, incluso si fallo)
      const { attempt } = await recordPrintAttempt({
        order: {
          id: orderData.id,
          tableId: orderData.tableId ?? null,
          tableName: tableName ?? null,
          sector: orderData.sector ?? null,
          waiterId: orderData.waiterId ?? null,
          waiterName: waiterName ?? null,
        },
        type: 'comanda',
        userId: session?.user.id ?? 'unknown',
        items: newItems.map((i) => ({
          productId: i.productId,
          name: i.name,
          qty: i.quantity - (i.sentQty ?? 0),
          station: (i.station as 'KITCHEN' | 'BAR' | null) ?? 'KITCHEN',
          notes: i.notes ?? null,
        })),
        requestPayload: { orderId: orderData.id, items: newItems },
        requestAt,
        status: printStatus,
        errorMessage,
        via,
        serviceResponse,
      });

      // Aplicar el intento a los items (solo sube printedQty si fue success)
      const updatedItems = applyPrintAttemptToItems(
        currentItems,
        attempt,
        newItems.map((i) => ({
          productId: i.productId,
          qty: i.quantity - (i.sentQty ?? 0),
        })),
      );
      setValue('items', updatedItems);

      if (existingOrder) {
        await updateOrder.mutateAsync({
          id: existingOrder.id,
          data: {
            items: updatedItems,
            updatedAt: new Date(),
          },
        });
      }

      if (printStatus === 'success') {
        toast.success({
          title: '¡Impresión exitosa!',
          description: 'Comanda impresa correctamente en la estación',
        });
      } else if (printStatus === 'queued') {
        toast.warning({
          title: 'Comanda encolada',
          description: 'Servicio local offline — se imprimira cuando vuelva',
        });
      } else {
        toast.error({
          title: 'Error de impresión',
          description:
            errorMessage ?? 'Revisa la impresora. Intento registrado en audit.',
        });
      }
    } finally {
      setIsPrintingComanda(false);
    }
  }, [
    watch,
    setValue,
    existingOrder,
    tableId,
    tableName,
    waiterName,
    session,
    toast,
    updateOrder,
  ]);

  // Reimprimir comanda completa (todos los items, sin importar sentQty)
  const handleReprintComanda = useCallback(async () => {
    const currentItems = getValues('items');
    if (currentItems.length === 0) {
      toast.info({
        title: 'Sin ítems',
        description: 'La orden no tiene productos',
      });
      return;
    }

    setIsPrintingComanda(true);
    const requestAt = new Date();
    let printStatus: PrintAttemptStatus = 'exception';
    let errorMessage: string | null = null;
    let via: 'local' | 'queue' | null = null;
    let serviceResponse: Record<string, unknown> | null = null;

    try {
      const currentNotes = getValues('notes') || null;
      const orderData = existingOrder
        ? { ...existingOrder, notes: currentNotes }
        : {
            id: `temp-${Date.now()}`,
            tableId,
            items: currentItems,
            status: getValues('status'),
            total: getValues('total'),
            subtotal: getValues('subtotal'),
            serviceCharge: getValues('serviceCharge'),
            tax: getValues('tax'),
            paymentMethod: getValues('paymentMethod'),
            paymentStatus: getValues('paymentStatus'),
            notes: currentNotes,
            waiterId: getValues('waiterId'),
            customerId: getValues('customerId'),
            customerAlias: getValues('customerAlias'),
            associateNumber: getValues('associateNumber'),
            sector: getValues('sector'),
            userId: session?.user.id ?? '',
            orderType: tableId ? 'dine-in' : 'takeaway',
            createdAt: new Date(),
            updatedAt: new Date(),
          };

      try {
        const result = await printComanda(
          orderData as Parameters<typeof printComanda>[0],
          currentItems,
          {
            tableId,
            tableName,
            waiterName,
            isCopy: true,
          },
        );
        via = (result as unknown as { via?: 'local' | 'queue' }).via ?? null;
        serviceResponse = result as unknown as Record<string, unknown>;

        if (result.success) {
          printStatus = via === 'queue' ? 'queued' : 'success';
        } else {
          printStatus = 'http_500';
          errorMessage = result.error ?? 'Error desconocido';
        }
      } catch (err) {
        const classified = classifyPrintError(err);
        printStatus = classified.status;
        errorMessage = classified.message;
      }

      // Registrar el intento en audit trail (tipo 'reprint' — no modifica printedQty)
      await recordPrintAttempt({
        order: {
          id: orderData.id,
          tableId: orderData.tableId ?? null,
          tableName: tableName ?? null,
          sector: orderData.sector ?? null,
          waiterId: orderData.waiterId ?? null,
          waiterName: waiterName ?? null,
        },
        type: 'reprint',
        userId: session?.user.id ?? 'unknown',
        items: currentItems.map((i) => ({
          productId: i.productId,
          name: i.name,
          qty: i.quantity,
          station: (i.station as 'KITCHEN' | 'BAR' | null) ?? 'KITCHEN',
          notes: i.notes ?? null,
        })),
        requestPayload: {
          orderId: orderData.id,
          items: currentItems,
          isCopy: true,
        },
        requestAt,
        status: printStatus,
        errorMessage,
        via,
        serviceResponse,
      });

      if (printStatus === 'success') {
        toast.success({
          title: '¡Impresión exitosa!',
          description: 'Comanda reimpresa correctamente en la estación',
        });
      } else if (printStatus === 'queued') {
        toast.warning({
          title: 'Reimpresion encolada',
          description: 'Servicio local offline',
        });
      } else {
        toast.error({
          title: 'Error de impresión',
          description: errorMessage ?? 'Revisa la impresora',
        });
      }
    } finally {
      setIsPrintingComanda(false);
    }
  }, [watch, existingOrder, tableId, tableName, waiterName, session, toast]);

  // Guardar orden + imprimir comanda en background (no bloquea UI)
  const handleProcessOrder = useCallback(async () => {
    const currentItems = getValues('items');
    if (currentItems.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    let orderToProcess: Order;

    // 1) Guardar/crear orden (bloqueante — necesario para tener ID)
    try {
      if (existingOrder) {
        await updateOrder.mutateAsync({
          id: existingOrder.id,
          data: {
            items: currentItems,
            waiterId: getValues('waiterId'),
            customerAlias: getValues('customerAlias'),
            associateNumber: getValues('associateNumber'),
            status: OrderStatusEnum.IN_PROGRESS,
            subtotal: getValues('subtotal'),
            serviceCharge: getValues('serviceCharge'),
            tax: getValues('tax'),
            total: getValues('total'),
            notes: getValues('notes') || null,
            updatedAt: new Date(),
          },
        });
        orderToProcess = existingOrder;
      } else {
        const isZoneOrder = false; // Zonas eliminadas
        let orderNumber: string | null = null;
        try {
          orderNumber = await generateOrderNumber();
        } catch {
          // sin numero legible si falla
        }

        const orderData: Omit<Order, 'id'> = {
          orderNumber,
          tableId: getValues('tableId'),
          waiterId: getValues('waiterId') || session?.user.id || null,
          customerAlias: getValues('customerAlias') || null,
          associateNumber: getValues('associateNumber') || null,
          sector: getValues('sector') || null,
          customerId: _selectedCustomer?.id || getValues('customerId') || null,
          userId: session?.user.id || '',
          status: OrderStatusEnum.IN_PROGRESS,
          orderType: getValues('tableId')
            ? OrderTypeEnum.DineIn
            : isDelivery
              ? OrderTypeEnum.Delivery
              : OrderTypeEnum.Takeaway,
          items: currentItems,
          subtotal: getValues('subtotal'),
          serviceCharge: getValues('serviceCharge'),
          tax: getValues('tax'),
          total: getValues('total'),
          paymentMethod: null,
          paymentStatus: PaymentStatusEnum.PENDING,
          notes: getValues('notes') || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        orderToProcess = await createOrder.mutateAsync(orderData);
        orderCreatedRef.current = true;
        setExistingOrder(orderToProcess);

        // Backend ya ocupo la mesa atomicamente al crear la orden.
        // No hace falta otro updateTable aqui.

        // fire-and-forget
        void import('@/services/firebase/almacenDiarioService')
          .then(({ vincularOrdenADiario }) =>
            vincularOrdenADiario(orderToProcess.id),
          )
          .catch(() => {});
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Error desconocido';
      toast.error({ title: 'Error al guardar orden', description: msg });
      setIsSubmitting(false);
      return;
    }

    // 2) Orden guardada → liberar UI YA. El usuario puede navegar a pagar.
    setIsSubmitting(false);
    if (isPrintServiceAvailable) {
      toast.success({
        title: 'Orden guardada',
        description: 'Enviando comanda a cocina...',
      });
    } else {
      toast.warning({
        title: 'Orden guardada',
        description: 'Items pendientes de imprimir (impresora desconectada)',
      });
    }

    // 3) Impresión + audit + items update corren en background
    const newItems = currentItems.filter(
      (item) => item.quantity > (item.sentQty ?? 0),
    );
    if (newItems.length === 0) return;

    const orderSnapshot = orderToProcess;
    const notesSnapshot = getValues('notes') || null;
    const tableNameSnapshot = tableName;
    const waiterNameSnapshot = waiterName;
    const userIdSnapshot = session?.user.id ?? 'unknown';
    const serviceAvailableSnapshot = isPrintServiceAvailable;

    void (async () => {
      const requestAt = new Date();
      let printStatus: PrintAttemptStatus = 'exception';
      let errorMessage: string | null = null;
      let via: 'local' | 'queue' | null = null;
      let serviceResponse: Record<string, unknown> | null = null;

      if (serviceAvailableSnapshot) {
        const orderWithNotes = { ...orderSnapshot, notes: notesSnapshot };
        try {
          const result = await printComanda(orderWithNotes, newItems, {
            tableId: orderSnapshot.tableId ?? null,
            tableName: tableNameSnapshot,
            waiterName: waiterNameSnapshot,
            cajaSummary: true,
          });
          via = (result as unknown as { via?: 'local' | 'queue' }).via ?? null;
          serviceResponse = result as unknown as Record<string, unknown>;
          if (result.success) {
            printStatus = via === 'queue' ? 'queued' : 'success';
          } else {
            printStatus = 'http_500';
            errorMessage = result.error ?? 'Error del print service';
          }
        } catch (err) {
          const classified = classifyPrintError(err);
          printStatus = classified.status;
          errorMessage = classified.message;
        }
      } else {
        printStatus = 'service_down';
        errorMessage = 'Impresora desconectada';
      }

      try {
        const { attempt } = await recordPrintAttempt({
          order: {
            id: orderSnapshot.id,
            tableId: orderSnapshot.tableId ?? null,
            tableName: tableNameSnapshot ?? null,
            sector: orderSnapshot.sector ?? null,
            waiterId: orderSnapshot.waiterId ?? null,
            waiterName: waiterNameSnapshot ?? null,
          },
          type: 'comanda',
          userId: userIdSnapshot,
          items: newItems.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.quantity - (i.sentQty ?? 0),
            station: (i.station as 'KITCHEN' | 'BAR' | null) ?? 'KITCHEN',
            notes: i.notes ?? null,
          })),
          requestPayload: {
            orderId: orderSnapshot.id,
            items: newItems,
            cajaSummary: true,
          },
          requestAt,
          status: printStatus,
          errorMessage,
          via,
          serviceResponse,
        });

        const latestItems = getValues('items');
        const updatedItems = applyPrintAttemptToItems(
          latestItems,
          attempt,
          newItems.map((i) => ({
            productId: i.productId,
            qty: i.quantity - (i.sentQty ?? 0),
          })),
        );
        setValue('items', updatedItems);

        // Solo actualizar la orden si hubo cambio en sentQty (success o queued)
        if (printStatus === 'success' || printStatus === 'queued') {
          await updateOrder.mutateAsync({
            id: orderSnapshot.id,
            data: { items: updatedItems, updatedAt: new Date() },
          });
        }
      } catch {
        // audit falló, no bloqueamos nada
      }

      if (printStatus === 'success') {
        toast.success({
          title: 'Comanda impresa',
          description: 'Enviada a cocina correctamente',
        });
      } else if (printStatus === 'queued') {
        toast.warning({
          title: 'Comanda encolada',
          description: 'Se imprimira cuando el servicio vuelva',
        });
      } else {
        toast.error({
          title: 'Impresion fallida',
          description:
            errorMessage ??
            'Items quedan pendientes. Reintenta con "Procesar Orden".',
        });
      }
    })();
  }, [
    watch,
    setValue,
    existingOrder,
    isSubmitting,
    isPrintServiceAvailable,
    _selectedCustomer,
    session,
    tableName,
    waiterName,
    toast,
    updateTable,
    updateOrder,
    createOrder,
  ]);

  const onSubmit = useCallback(
    async (data: OrderFormValues) => {
      if (isSubmitting) return;

      setIsSubmitting(true);

      let targetOrderId: string;
      let orderForPrint: Order;

      try {
        if (existingOrder) {
          const updateData = {
            ...data,
            status: OrderStatusEnum.IN_PROGRESS,
            customerId: _selectedCustomer?.id || data.customerId,
            updatedAt: new Date(),
            notes: data.notes || null,
          };

          await updateOrder.mutateAsync({
            id: existingOrder.id,
            data: updateData,
          });
          targetOrderId = existingOrder.id;
          orderForPrint = {
            ...existingOrder,
            ...updateData,
            id: existingOrder.id,
          } as Order;
        } else {
          const isZoneOrder = false; // Zonas eliminadas
          let orderNumber: string | null = null;
          try {
            orderNumber = await generateOrderNumber();
          } catch {
            // sin numero legible si falla
          }

          const orderData: Omit<Order, 'id'> = {
            ...data,
            orderNumber,
            status: OrderStatusEnum.IN_PROGRESS,
            customerId: _selectedCustomer?.id || null,
            userId: session?.user.id || '',
            orderType: data.tableId
                ? OrderTypeEnum.DineIn
                : isDelivery
                  ? OrderTypeEnum.Delivery
                  : OrderTypeEnum.Takeaway,
            createdAt: new Date(),
            updatedAt: new Date(),
            notes: data.notes || null,
          };

          const createdOrder = await createOrder.mutateAsync(orderData);
          orderCreatedRef.current = true;
          targetOrderId = createdOrder.id;
          orderForPrint = createdOrder;

          // Backend ya ocupo la mesa atomicamente al crear la orden.

          void import('@/services/firebase/almacenDiarioService')
            .then(({ vincularOrdenADiario }) =>
              vincularOrdenADiario(createdOrder.id),
            )
            .catch(() => {});
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Error desconocido';
        toast.error({
          title: 'Error al guardar',
          description: `No se pudo guardar la orden: ${errorMessage}`,
          duration: 5000,
        });
        setIsSubmitting(false);
        return;
      }

      // Orden guardada: navegar YA, sin esperar impresion
      const currentItems = data.items || [];
      const newItems = currentItems.filter(
        (item) => item.quantity > (item.sentQty ?? 0),
      );
      const hasNewItems = newItems.length > 0;

      if (hasNewItems && !isPrintServiceAvailable) {
        toast.warning({
          title: existingOrder ? 'Orden actualizada' : 'Orden creada',
          description: 'Items pendientes de imprimir (impresora desconectada)',
        });
      } else {
        toast.success({
          title: existingOrder ? 'Orden actualizada' : 'Orden creada',
          description: hasNewItems
            ? 'Enviando comanda a cocina...'
            : 'Los cambios se guardaron correctamente',
        });
      }

      // Impresion + audit en background (fire-and-forget antes del redirect
      // para que los fetches queden en vuelo y el browser los complete).
      if (hasNewItems) {
        const tableNameSnapshot = tableName;
        const waiterNameSnapshot = waiterName;
        const userIdSnapshot = session?.user.id ?? 'unknown';
        const serviceAvailableSnapshot = isPrintServiceAvailable;

        void (async () => {
          const requestAt = new Date();
          let printStatus: PrintAttemptStatus = 'exception';
          let errorMessage: string | null = null;
          let via: 'local' | 'queue' | null = null;
          let serviceResponse: Record<string, unknown> | null = null;

          if (serviceAvailableSnapshot) {
            try {
              const result = await printComanda(
                orderForPrint as Parameters<typeof printComanda>[0],
                newItems,
                {
                  tableId: orderForPrint.tableId ?? null,
                  tableName: tableNameSnapshot,
                  waiterName: waiterNameSnapshot,
                  cajaSummary: false,
                },
              );
              via =
                (result as unknown as { via?: 'local' | 'queue' }).via ?? null;
              serviceResponse = result as unknown as Record<string, unknown>;
              if (result.success) {
                printStatus = via === 'queue' ? 'queued' : 'success';
              } else {
                printStatus = 'http_500';
                errorMessage = result.error ?? 'Error del print service';
              }
            } catch (err) {
              const classified = classifyPrintError(err);
              printStatus = classified.status;
              errorMessage = classified.message;
            }
          } else {
            printStatus = 'service_down';
            errorMessage = 'Impresora desconectada';
          }

          try {
            await recordPrintAttempt({
              order: {
                id: targetOrderId,
                tableId: orderForPrint.tableId ?? null,
                tableName: tableNameSnapshot ?? null,
                sector: orderForPrint.sector ?? null,
                waiterId: orderForPrint.waiterId ?? null,
                waiterName: waiterNameSnapshot ?? null,
              },
              type: 'comanda',
              userId: userIdSnapshot,
              items: newItems.map((i) => ({
                productId: i.productId,
                name: i.name,
                qty: i.quantity - (i.sentQty ?? 0),
                station: (i.station as 'KITCHEN' | 'BAR' | null) ?? 'KITCHEN',
                notes: i.notes ?? null,
              })),
              requestPayload: { orderId: targetOrderId, items: newItems },
              requestAt,
              status: printStatus,
              errorMessage,
              via,
              serviceResponse,
            });
          } catch {
            // audit falló silente
          }
        })();
      }

      // Hard redirect garantizado
      setIsSubmitting(false);
      window.location.href = `/private/pos/payment/${targetOrderId}`;
    },
    [
      isSubmitting,
      existingOrder,
      router,
      _selectedCustomer,
      session,
      toast,
      createOrder,
      updateOrder,
      updateTable,
      isPrintServiceAvailable,
      tableName,
      waiterName,
    ],
  );

  if (isLoadingOrder) {
    return (
      <Loader
        fullScreen
        text="Cargando orden existente..."
        size="lg"
        color="primary"
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      {/* Header compacto con buscador centrado */}
      <div className="bg-surface shadow-sm border-b border-line">
        <div className="px-3 py-2 sm:px-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            {/* Lado izquierdo: Volver + Info */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* <a> nativo en vez de router.push para garantizar navegacion
                  aunque el soft-routing del App Router quede trabado. */}
              <a
                href={
                  isWaiter
                    ? '/private/waiter'
                    : '/private/pos'
                }
                className="flex items-center gap-1.5 text-dim hover:text-content border border-line h-9 px-3 rounded-xl text-sm font-medium no-underline"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{'Mesas'}</span>
              </a>

              {tableId ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-elevated text-dim rounded-lg text-xs font-medium border border-line">
                  <span className="w-2 h-2 bg-brand rounded-full"></span>
                  <span>{tableName ?? `Mesa ${tableId.slice(-4).toUpperCase()}`}</span>
                </div>
              ) : (
                /* Toggle Para Llevar / Delivery cuando no hay mesa */
                <div className="flex items-center gap-1 bg-elevated border border-line rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setIsDelivery(false)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                      !isDelivery ? 'bg-surface text-brand shadow-sm border border-line' : 'text-dim hover:text-content'
                    }`}
                  >
                    <span>🛍 Para Llevar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDelivery(true)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                      isDelivery ? 'bg-surface text-ok shadow-sm border border-ok/30' : 'text-dim hover:text-content'
                    }`}
                  >
                    <span>🚚 Delivery</span>
                  </button>
                </div>
              )}
              {/* Selector de mesonero (oculto si el que usa es waiter — ya es el) */}
              <div
                className={`relative ${isWaiter ? 'hidden' : ''}`}
                ref={waiterDropdownRef}
              >
                <button
                  type="button"
                  onClick={() => setShowWaiterDropdown((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    selectedWaiterId
                      ? 'bg-ok/15 text-ok border-ok/20 hover:bg-ok/25'
                      : 'bg-surface text-dim border-line hover:border-line hover:text-brand'
                  }`}
                >
                  {selectedWaiterId ? (
                    <>
                      <UserCheck className="w-3 h-3" />
                      <span>{waiterName ?? '...'}</span>
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3 h-3" />
                      <span>Asignar mesonero</span>
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </>
                  )}
                </button>

                {showWaiterDropdown && (
                  <div className="absolute left-0 top-full mt-1 z-50 bg-surface border border-line rounded-lg shadow-lg min-w-[180px] py-1">
                    {waiters.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-dim">
                        Sin mesoneros activos
                      </p>
                    ) : (
                      waiters.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setSelectedWaiterId(w.id);
                            setShowWaiterDropdown(false);
                          }}
                          className={`w-full text-left flex items-center gap-2 px-3 py-2 text-xs hover:bg-elevated transition-colors ${
                            selectedWaiterId === w.id
                              ? 'text-ok font-semibold bg-ok/15'
                              : 'text-dim'
                          }`}
                        >
                          <UserCheck className="w-3 h-3 flex-shrink-0" />
                          {w.name}
                        </button>
                      ))
                    )}
                    {selectedWaiterId && (
                      <>
                        <div className="border-t border-line my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedWaiterId(null);
                            setShowWaiterDropdown(false);
                          }}
                          className="w-full text-left flex items-center gap-2 px-3 py-2 text-xs text-danger hover:bg-danger/10 transition-colors"
                        >
                          <X className="w-3 h-3 flex-shrink-0" />
                          Quitar mesonero
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
              {existingOrder && (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-accent/15 text-accent rounded-lg text-xs font-medium border border-accent/20">
                  <span className="w-2 h-2 bg-accent rounded-full"></span>
                  <span>#{existingOrder.id.slice(-6).toUpperCase()}</span>
                  {existingOrder.createdAt && (
                    <span className="text-accent ml-1">
                      ·{' '}
                      {new Date(
                        typeof existingOrder.createdAt === 'object' &&
                        'seconds' in
                          (existingOrder.createdAt as Record<string, unknown>)
                          ? (
                              existingOrder.createdAt as unknown as {
                                seconds: number;
                              }
                            ).seconds * 1000
                          : existingOrder.createdAt,
                      ).toLocaleDateString('es-VE', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Centro: Buscador */}
            <div className="flex-1 flex sm:justify-center">
              <div className="relative w-full sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-dim w-4 h-4" />
                <Input
                  type="text"
                  placeholder="Buscar productos..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 h-9 text-sm border-line focus:border-brand focus:ring-brand/20 bg-elevated focus:bg-surface rounded-lg w-full"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-dim hover:text-dim"
                  >
                    <span className="text-xs">✕</span>
                  </button>
                )}
              </div>
            </div>

            {/* Lado derecho: espacio para balance visual */}
            <div className="min-w-fit w-[40px]"></div>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        onKeyDown={(e) => {
          // Prevenir que cualquier tecla envíe el formulario accidentalmente
          // Solo permitir el envío mediante el botón explícito
          if (e.key === 'Enter') {
            const target = e.target as HTMLElement;
            if (
              target.tagName !== 'BUTTON' ||
              target.getAttribute('type') !== 'submit'
            ) {
              e.preventDefault();
            }
          }
        }}
        className="w-full xl:h-[calc(100vh-60px)] flex flex-col"
      >
        <div className="flex-1 flex flex-col xl:flex-row gap-4 p-3 sm:p-4 xl:overflow-hidden">
          <div className="xl:flex-1 xl:min-h-0 xl:overflow-hidden">
            <ProductSelector
              products={productsData}
              onAddProductAction={handleAddProduct}
              searchTerm={searchTerm}
            />
          </div>
          <div className="w-full xl:w-[380px] flex flex-col xl:overflow-hidden">
            {/* Panel derecho unificado */}
            <div className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50 rounded-xl flex flex-col xl:overflow-hidden xl:flex-1">
              {/* Campos de identificación del cliente */}
              <div className="border-b border-line p-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <User2 className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dim" />
                    <Input
                      type="text"
                      placeholder="Alias del cliente..."
                      {...register('customerAlias', {
                        setValueAs: (v) => (v === '' ? null : v),
                      })}
                      className="h-8 text-xs border-line focus:border-brand focus:ring-brand/20 pl-7"
                    />
                  </div>
                  <div className="relative w-28">
                    <Hash className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-dim" />
                    <Input
                      type="text"
                      placeholder="N° socio"
                      {...register('associateNumber', {
                        setValueAs: (v) => (v === '' ? null : v),
                        onBlur: () => void handleLookupMember(),
                      })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleLookupMember();
                        }
                      }}
                      disabled={isLookingUpMember}
                      className="h-8 text-xs border-line focus:border-brand focus:ring-brand/20 pl-7"
                    />
                  </div>
                </div>
              </div>

              {/* Order Summary — aislado del padre con useWatch */}
              <div className="flex-1 overflow-auto">
                <OrderSummaryBound
                  control={control}
                  products={productsData}
                  tableId={tableId}
                  onRemoveItemAction={handleRemoveItem}
                  onQuantityChangeAction={handleQuantityChange}
                  onItemNotesChangeAction={handleItemNotesChange}
                  onDeliveryChangeAction={handleDeliveryChange}
                />
              </div>

              {/* Comentario general de la orden */}
              <div className="border-t border-line px-3 py-2">
                <div className="flex items-center gap-1.5 mb-1">
                  <MessageSquareText className="w-3.5 h-3.5 text-accent" />
                  <span className="text-[11px] font-semibold text-dim">
                    Comentario de la orden
                  </span>
                </div>
                <textarea
                  placeholder="Ej: Sin cubiertos, mesa cerca de la ventana..."
                  {...register('notes')}
                  rows={2}
                  className="w-full text-xs border border-line rounded-lg px-2.5 py-1.5 focus:border-accent focus:ring-1 focus:ring-accent/20 resize-none bg-accent/10 placeholder:text-dim"
                />
              </div>

              {/* Botones de accion (footer) — aislado con useWatch */}
              <OrderActionsFooter
                control={control}
                formErrors={formState.errors}
                formSubmitted={formState.isSubmitted}
                existingOrder={existingOrder}
                isSubmitting={isSubmitting}
                isLoadingOrder={isLoadingOrder}
                isPrintingComanda={isPrintingComanda}
                isPrintServiceAvailable={isPrintServiceAvailable}
                onProcessOrder={() => void handleProcessOrder()}
                onReprintComanda={() => void handleReprintComanda()}
              />
            </div>
          </div>
        </div>
      </form>

      {/* Modal de confirmación de eliminación */}
      <Modal isOpen={showDeleteConfirm} onClose={cancelDeleteItem}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-shrink-0 w-10 h-10 bg-danger/15 rounded-full flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-danger" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-content">
                Confirmar eliminación
              </h3>
              <p className="text-sm text-dim">
                Esta acción no se puede deshacer
              </p>
            </div>
          </div>

          <div className="mb-6">
            <p className="text-dim">
              ¿Estás seguro de que deseas eliminar{' '}
              <span className="font-semibold text-danger">
                {itemToDelete?.name}
              </span>{' '}
              de la orden?
            </p>
          </div>

          <div className="flex gap-3 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={cancelDeleteItem}
              className="px-4 py-2 border-line text-dim hover:bg-elevated"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={confirmDeleteItem}
              className="px-4 py-2 bg-danger hover:bg-danger text-white"
            >
              Eliminar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ─── Subcomponentes que aislan las subscripciones del form ───────────────
// El padre OrderPage NO llama watch() ni useWatch() a nivel de render para
// evitar re-renders del arbol completo en cada tecla. Los sub-componentes
// de abajo son los unicos que se re-renderizan cuando cambian items/totals.

type OrderSummaryBoundProps = {
  control: Control<OrderFormValues>;
  products: Product[];
  tableId: string | null;
  onRemoveItemAction: (e: React.MouseEvent, index: number) => void;
  onQuantityChangeAction: (index: number, quantity: number) => void;
  onItemNotesChangeAction: (index: number, notes: string) => void;
  onDeliveryChangeAction?: (index: number, qty: number) => void;
};

function OrderSummaryBound({
  control,
  products,
  tableId,
  onRemoveItemAction,
  onQuantityChangeAction,
  onItemNotesChangeAction,
  onDeliveryChangeAction,
}: OrderSummaryBoundProps) {
  const items = useWatch({ control, name: 'items' }) ?? [];
  const subtotal = useWatch({ control, name: 'subtotal' }) ?? 0;
  const serviceCharge = useWatch({ control, name: 'serviceCharge' }) ?? 0;
  const tax = useWatch({ control, name: 'tax' }) ?? 0;
  const total = useWatch({ control, name: 'total' }) ?? 0;
  return (
    <OrderSummary
      items={items}
      products={products}
      subtotal={subtotal}
      serviceCharge={serviceCharge}
      tax={tax}
      total={total}
      tableId={tableId}
      onRemoveItemAction={onRemoveItemAction}
      onQuantityChangeAction={onQuantityChangeAction}
      onItemNotesChangeAction={onItemNotesChangeAction}
      onDeliveryChangeAction={onDeliveryChangeAction}
    />
  );
}

type OrderActionsFooterProps = {
  control: Control<OrderFormValues>;
  formErrors: Record<string, { message?: string } | undefined>;
  formSubmitted: boolean;
  existingOrder: Order | null;
  isSubmitting: boolean;
  isLoadingOrder: boolean;
  isPrintingComanda: boolean;
  isPrintServiceAvailable: boolean;
  onProcessOrder: () => void;
  onReprintComanda: () => void;
};

function OrderActionsFooter({
  control,
  formErrors,
  formSubmitted,
  existingOrder,
  isSubmitting,
  isLoadingOrder,
  isPrintingComanda,
  isPrintServiceAvailable,
  onProcessOrder,
  onReprintComanda,
}: OrderActionsFooterProps) {
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const isWaiter =
    ((session?.user as any)?.role as string | undefined) === 'waiter';
  const itemsRaw = useWatch({ control, name: 'items' });
  const total = useWatch({ control, name: 'total' }) ?? 0;
  const items = useMemo(() => itemsRaw ?? [], [itemsRaw]);
  const itemsLen = items.length;
  const newItemsCount = useMemo(
    () => items.filter((i) => i.quantity > (i.sentQty ?? 0)).length,
    [items],
  );

  return (
    <div className="border-t border-line p-3">
      <div className="text-center mb-2">
        <div className="text-xs text-dim">
          {itemsLen === 0
            ? 'Agrega productos para continuar'
            : `${itemsLen} producto${itemsLen !== 1 ? 's' : ''} - Total: $${total.toFixed(2)}`}
        </div>
        {existingOrder && (
          <div className="text-[11px] text-accent font-medium mt-0.5">
            Editando orden existente
          </div>
        )}
        {formSubmitted && Object.keys(formErrors).length > 0 && (
          <div className="mt-1.5 p-1.5 bg-danger/10 border border-danger/20 rounded text-[11px] text-danger">
            <div className="font-semibold mb-0.5">Errores de validacion:</div>
            {Object.entries(formErrors).map(([field, error]) => (
              <div key={field} className="text-left">
                {field}: {error?.message || 'Error desconocido'}
              </div>
            ))}
          </div>
        )}
      </div>

      <Button
        type="button"
        disabled={itemsLen === 0 || isSubmitting || isLoadingOrder}
        onClick={onProcessOrder}
        className="w-full h-10 mb-2 bg-gradient-to-r from-ok to-ok/80 hover:from-ok/90 hover:to-ok shadow-md text-white disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs font-semibold relative transition-all duration-200"
      >
        {isSubmitting ? (
          <>
            <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white"></div>
            <span>Procesando...</span>
          </>
        ) : (
          <>
            <ChefHat className="w-3.5 h-3.5" />
            <span>Procesar Orden</span>
            {isPrintServiceAvailable && newItemsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-danger text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                {newItemsCount}
              </span>
            )}
            {isPrintServiceAvailable && (
              <Printer className="w-3 h-3 opacity-70" />
            )}
          </>
        )}
      </Button>

      {existingOrder && isPrintServiceAvailable && (
        <Button
          type="button"
          disabled={itemsLen === 0 || isPrintingComanda}
          onClick={onReprintComanda}
          className="w-full h-9 mb-2 bg-elevated hover:bg-elevated text-dim border border-line disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs font-medium"
        >
          {isPrintingComanda ? (
            <>
              <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-dim"></div>
              <span>Reimprimiendo...</span>
            </>
          ) : (
            <>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reimprimir Comanda</span>
              <Printer className="w-3 h-3 opacity-60" />
            </>
          )}
        </Button>
      )}

      <div className={`grid ${isWaiter ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
        {/* <a> nativo: garantiza navegacion incluso si el router queda trabado */}
        <a
          href={
            isWaiter
              ? null
                ? '/private/waiter/zonas'
                : '/private/waiter'
              : '/private/pos'
          }
          className="h-10 px-3 border border-line text-dim hover:bg-elevated flex items-center justify-center gap-1.5 text-xs font-medium rounded-xl no-underline"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Volver</span>
        </a>

        {/* "Ir a Pagar" solo para cajero/admin. El mesonero envia la orden
            con "Procesar Orden" y el cobro lo hace caja. */}
        {!isWaiter && (
          <Button
            type="submit"
            disabled={itemsLen === 0 || isLoadingOrder || isSubmitting}
            className="h-10 px-4 bg-gradient-to-r from-brand to-brand-light hover:from-brand-light hover:to-brand shadow-md text-white disabled:opacity-50 flex items-center justify-center gap-1.5 text-xs font-semibold transition-all duration-200"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Ir a Pagar</span>
          </Button>
        )}
      </div>
    </div>
  );
}
