// app/pos/payment/[orderId]/page.tsx
'use client';
import { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Order } from '@/modelTypes/order';
import { Table as TableModel } from '@/modelTypes/table';
import { PRIVATE_ROUTES } from '@/shared/constantsRoutes/routes';
import {
  CurrencyEnum,
  InvoiceStatusEnum,
  OrderStatusEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PaymentTypeEnum,
  TableStatusEnum,
} from '@/shared';
import {
  useCreateAccountsReceivable,
  useUpdateAccountsReceivable,
} from '@/hooks/useAccountsReceivable';
import { useCreateInvoice, useUpdateInvoice } from '@/hooks/useInvoices';
import { useCreatePayment } from '@/hooks/usePayments';
import { usePaymentsByOrder } from '@/hooks/usePayments';
import { useInvoiceByOrder } from '@/hooks/useInvoices';
import { useProducts } from '@/hooks/useProducts';
import { useCreateTip } from '@/hooks/useTips';
import { useUsers } from '@/hooks/useUsers';
import { useCustomer, useCustomerByMember } from '@/hooks/useCustomers';
import { useOrder, useUpdateOrder } from '@/hooks/useOrders';
import { useTable, useUpdateTable } from '@/hooks/useTables';
import {
  getPagoMovilByReference,
  isPaymentReferenceUsed,
  isReferenceAlreadyVerified,
  getCustomerReceivables,
  createPagoMovilRecord,
} from '@/hooks/usePagoMovil';
import { api } from '@/services/api/apiClient';
import {
  checkPrintService,
  printPrecuenta,
} from '@/features/pos/services/thermalPrintService';
import { Payment } from '@/modelTypes/payment';
import { Customer } from '@/modelTypes/customer';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import { PagoMovil } from '@/modelTypes/pagoMovil';
import { Invoice } from '@/modelTypes/invoice';
// BCV rate will be fetched from API route
import {
  saveBcvRateToCache,
  getBcvRateFromCache,
} from '@/shared/utils/bcvRateCache';
import { bsToUsd } from '@/shared/utils/currencyHelpers';
import { VENEZUELAN_BANKS } from '@/shared/constants/banks';
import { getDisplayOrderNumber } from '@/shared/utils/orderNumber';
import { Input } from '@/components/shared/input/input';
import { Card } from '@/components/shared/card/card';
import { Button } from '@/components/shared/button/Button';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Calculator,
  Award,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  DollarSign,
  Edit3,
  Plus,
  Save,
  Smartphone,
  Trash2,
  TrendingUp,
  X,
  XCircle,
  CheckCircle,
  FileText,
} from 'lucide-react';
import { ColumnDef } from '@tanstack/react-table';
import { OrderItem } from '@/modelTypes/orderItem';
import Table from '@/components/shared/Table';
import CustomerSearch from '@/features/pos/CustomerSearch';
import Modal from '@/components/shared/modal';
import { useToast } from '@/components/hooks/useToast';
import { useUserStore } from '@/shared/store/useUserStore';

interface PageProps {
  params: Promise<{ orderId: string }>;
}

// Categorías de alcohol — el crédito socio NO aplica para estas
const ALCOHOL_CATEGORY_IDS = new Set([
  '3SnU7SJqMztCCMKGyYrr', // Bebidas y Alcohol
  'bebidas', // Tragos
  'l7bph5eKCKCxNEB0Zld6', // Cervezas
  'gf1r8HjIhC2Lg2eQkBSE', // Botellas
]);

export default function PaymentPage({ params }: PageProps) {
  const { orderId } = use(params);
  const router = useRouter();
  const toast = useToast();
  const { user } = useUserStore();
  const { data: order } = useOrder(orderId);
  const { data: table } = useTable(order?.tableId || '');
  const { data: paymentsFromOrder = [] } = usePaymentsByOrder(orderId);
  const { data: invoicesFromOrder = [] } = useInvoiceByOrder(orderId);
  const updateOrder = useUpdateOrder();
  const updateTable = useUpdateTable();
  const { data: productsData = [] } = useProducts();
  const { data: usersData = [] } = useUsers();
  const { data: customerFromId } = useCustomer(order?.customerId || '');
  const { data: customerFromMember } = useCustomerByMember(
    order?.associateNumber || '',
  );
  const createAccountsReceivable = useCreateAccountsReceivable();
  const updateAccountsReceivable = useUpdateAccountsReceivable();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const createPayment = useCreatePayment();
  const createTip = useCreateTip();
  const [loading, setLoading] = useState(true);

  // Verificar permisos de acceso - Solo ADMIN, MANAGER, CASHIER pueden procesar pagos
  useEffect(() => {
    if (user?.role === 'waiter' || user?.role === 'kitchen') {
      toast.error({
        title: 'Acceso Denegado',
        description: 'No tienes permisos para acceder a la pantalla de pagos',
      });
      router.push(PRIVATE_ROUTES.POS);
    }
  }, [user, router, toast]);

  // Sincronizar cliente cargado desde el hook (por customerId o associateNumber)
  useEffect(() => {
    if (customerFromId) {
      setSelectedCustomer(customerFromId);
    } else if (customerFromMember) {
      setSelectedCustomer(customerFromMember);
      setShowCustomerSearch(true);
    }
  }, [customerFromId, customerFromMember]);

  // Cargar tasa BCV una vez que la orden esté disponible.
  // Se ejecuta una sola vez por orden (guardia con ref) para evitar refetches
  // innecesarios de la API si el componente re-renderiza.
  const bcvLoadedForOrderRef = useRef<string | null>(null);
  useEffect(() => {
    if (!order) return;
    if (bcvLoadedForOrderRef.current === order.id) return;
    bcvLoadedForOrderRef.current = order.id;

    if (
      order.paymentStatus === PaymentStatusEnum.PENDING_VERIFICATION &&
      order.bcvRate
    ) {
      setBcvRate(order.bcvRate);
      setIsUsingDefaultRate(false);
      bcvRateFromOrderRef.current = true;
    } else {
      void loadBcvRate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  // Sincronizar pagos e invoices cargados desde los hooks
  useEffect(() => {
    if (order?.paymentStatus === PaymentStatusEnum.PARTIAL) {
      setPreviousPayments(paymentsFromOrder);
      const prevTotal = paymentsFromOrder.reduce((sum, p) => sum + p.amount, 0);
      setPreviousPaymentsTotal(prevTotal);
      if (invoicesFromOrder.length > 0) {
        setExistingInvoice(invoicesFromOrder[0]);
      }
    }
  }, [paymentsFromOrder, invoicesFromOrder, order?.paymentStatus]);


  const [isProcessing, setIsProcessing] = useState(false);
  const [bcvRate, setBcvRate] = useState<number>(0);
  const [loadingRate, setLoadingRate] = useState(false);
  const [isEditingRate, setIsEditingRate] = useState(false);
  const [tempRateValue, setTempRateValue] = useState<string>('');
  const [isUsingDefaultRate, setIsUsingDefaultRate] = useState(false);

  // Estados para propinas
  const [tipAmount, setTipAmount] = useState(0);
  const [selectedTip, setSelectedTip] = useState<number | null>(null);
  const [customTipBs, setCustomTipBs] = useState<string>('');
  const [showCustomTip, setShowCustomTip] = useState(false);

  // Estados para pago parcial con retorno (Fase 1)
  const [previousPayments, setPreviousPayments] = useState<Payment[]>([]);
  const [previousPaymentsTotal, setPreviousPaymentsTotal] = useState(0);
  const [existingInvoice, setExistingInvoice] = useState<Invoice | null>(null);
  const [showPreviousPayments, setShowPreviousPayments] = useState(false);

  // Estados para múltiples tarjetas (Fase 3)
  interface CardPaymentEntry {
    amount: string;
    reference: string;
  }
  const [cardPayments, setCardPayments] = useState<CardPaymentEntry[]>([
    { amount: '', reference: '' },
  ]);

  // Estado para UI colapsable (Fase 4)
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);

  // Estados para métodos de pago y montos
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState<
    PaymentMethodEnum[]
  >([]);
  const [paymentAmounts, setPaymentAmounts] = useState<
    Record<PaymentMethodEnum, string>
  >({
    [PaymentMethodEnum.CASH_BS]: '',
    [PaymentMethodEnum.CASH_USD]: '',
    [PaymentMethodEnum.CARD]: '',
    [PaymentMethodEnum.TRANSFER]: '',
    [PaymentMethodEnum.PAGO_MOVIL]: '',
    [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: '',
    [PaymentMethodEnum.MIXED]: '',
    [PaymentMethodEnum.PENDING]: '',
  });

  // Estado para referencias de pago (tarjeta, transferencia)
  const [paymentReferences, setPaymentReferences] = useState<
    Record<PaymentMethodEnum, string>
  >({
    [PaymentMethodEnum.CASH_BS]: '',
    [PaymentMethodEnum.CASH_USD]: '',
    [PaymentMethodEnum.CARD]: '',
    [PaymentMethodEnum.TRANSFER]: '',
    [PaymentMethodEnum.PAGO_MOVIL]: '',
    [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: '',
    [PaymentMethodEnum.MIXED]: '',
    [PaymentMethodEnum.PENDING]: '',
  });

  // Estados para cliente y cuentas por cobrar
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [customerReceivables, setCustomerReceivables] = useState<
    AccountReceivable[]
  >([]);
  const [showReceivables, setShowReceivables] = useState(false);
  const [selectedReceivables, setSelectedReceivables] = useState<Set<string>>(
    new Set(),
  );
  const [showReceivablesDetail, setShowReceivablesDetail] = useState(false);

  // Estados para modal de Pago Móvil
  const [showPagoMovilModal, setShowPagoMovilModal] = useState(false);
  const [pagoMovilMode, setPagoMovilMode] = useState<'manual' | 'auto'>(
    'manual',
  );
  const [pagoMovilData, setPagoMovilData] = useState({
    amount: '',
    reference: '',
    phone: '',
    cedula: '',
    banco: '',
    fechaPago: new Date().toISOString().split('T')[0], // YYYY-MM-DD, por defecto hoy
  });

  // Estados para pagos móviles verificados
  const [verifiedPagoMoviles, setVerifiedPagoMoviles] = useState<PagoMovil[]>(
    [],
  );
  const [_isVerifyingPayment, _setIsVerifyingPayment] = useState(false);
  const [_currentVerificationToast, _setCurrentVerificationToast] = useState<
    string | null
  >(null);

  // Estados para confirmación de eliminación
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    index: number;
    name: string;
  } | null>(null);

  // Estado de crédito socio
  interface MemberCreditInfo {
    associateNumber: string;
    nombre: string;
    creditLimit: number;
    creditUsed: number;
    creditAvailable: number;
    creditMonthsPaid: number;
  }
  const [memberCredit, setMemberCredit] = useState<MemberCreditInfo | null>(
    null,
  );
  const [appliedMemberCredit, setAppliedMemberCredit] = useState(0);
  const [eligibleCreditAmount, setEligibleCreditAmount] = useState(0);
  const [isLoadingCredit, setIsLoadingCredit] = useState(false);

  // Estado para dividir cuenta
  // Map<itemIndex, cantidadSeleccionada> — null = cuenta completa (sin dividir)
  const [splitMode, setSplitMode] = useState(false);
  const [splitSelection, setSplitSelection] = useState<Map<number, number>>(
    new Map(),
  );

  // Inicializar splitSelection cuando se activa el modo dividir
  const toggleSplitMode = () => {
    if (!splitMode && order) {
      // Al activar, seleccionar todos los items con su cantidad completa
      const allSelected = new Map<number, number>();
      order.items.forEach((item, index) => {
        allSelected.set(index, item.quantity);
      });
      setSplitSelection(allSelected);
    }
    setSplitMode(!splitMode);
  };

  const handleSplitToggleItem = (index: number, maxQty: number) => {
    setSplitSelection((prev) => {
      const next = new Map(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.set(index, maxQty);
      }
      return next;
    });
  };

  const handleSplitQtyChange = (index: number, qty: number, maxQty: number) => {
    setSplitSelection((prev) => {
      const next = new Map(prev);
      if (qty <= 0) {
        next.delete(index);
      } else {
        next.set(index, Math.min(qty, maxQty));
      }
      return next;
    });
  };

  // Calcular subtotal de la seleccion parcial
  const splitSubtotal = (() => {
    if (!splitMode || !order) return null;
    let total = 0;
    splitSelection.forEach((qty, index) => {
      const item = order.items[index];
      if (item) {
        total += item.unitPrice * qty;
      }
    });
    return total;
  })();

  // Estado del servicio de impresion
  const [isPrintServiceAvailable, setIsPrintServiceAvailable] = useState(false);
  const [isPrintingPrecuenta, setIsPrintingPrecuenta] = useState(false);

  // Ref para controlar si ya se mostró el toast de BCV
  const bcvToastShownRef = useRef(false);
  // Ref para indicar que la tasa fue seteada desde la orden del mesonero
  const bcvRateFromOrderRef = useRef(false);

  // Verificar disponibilidad del servicio de impresion
  useEffect(() => {
    void checkPrintService().then(setIsPrintServiceAvailable);
  }, []);

  const handleUpdateQuantity = async (
    itemIndex: number,
    newQuantity: number,
  ) => {
    if (!order || newQuantity < 0) return;

    const updatedItems = [...order.items];
    if (newQuantity === 0) {
      updatedItems.splice(itemIndex, 1);
    } else {
      // Actualizar cantidad
      updatedItems[itemIndex] = {
        ...updatedItems[itemIndex],
        quantity: newQuantity,
      };
    }

    // Recalcular totales
    const newSubtotal = updatedItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );
    const newServiceCharge = order.waiterId ? newSubtotal * 0.1 : 0;
    const newTotal = newSubtotal + newServiceCharge;

    try {
      await updateOrder.mutateAsync({
        id: order.id,
        data: {
          items: updatedItems,
          subtotal: newSubtotal,
          serviceCharge: newServiceCharge,
          tax: 0,
          total: newTotal,
          updatedAt: new Date(),
        },
      });

      // Actualizar estado local
      const updatedOrder = {
        ...order,
        items: updatedItems,
        subtotal: newSubtotal,
        serviceCharge: newServiceCharge,
        tax: 0,
        total: newTotal,
      };
      setOrder(updatedOrder);
    } catch {
      // Error updating order
    }
  };

  const handleRemoveItem = (itemIndex: number) => {
    if (!order) return;

    const item = order.items[itemIndex];
    if (item) {
      setItemToDelete({ index: itemIndex, name: item.name });
      setShowDeleteConfirm(true);
    }
  };

  const confirmDeleteItem = async () => {
    if (itemToDelete) {
      await handleUpdateQuantity(itemToDelete.index, 0);

      toast.success({
        title: 'Producto eliminado',
        description: `${itemToDelete.name} ha sido eliminado de la orden`,
      });
    }

    setShowDeleteConfirm(false);
    setItemToDelete(null);
  };

  const cancelDeleteItem = () => {
    setShowDeleteConfirm(false);
    setItemToDelete(null);
  };

  // Definir columnas para la tabla de items
  const columns: ColumnDef<OrderItem>[] = [
    // Columna de checkbox para dividir cuenta
    ...(splitMode
      ? [
          {
            id: 'split',
            header: () => {
              // Cuando hay pagos previos no hay select-all
              if (previousPaymentsTotal > 0)
                return <span className="text-[10px] text-dim">Sel.</span>;
              return (
                <input
                  type="checkbox"
                  checked={
                    order ? splitSelection.size === order.items.length : false
                  }
                  onChange={() => {
                    if (!order) return;
                    if (splitSelection.size === order.items.length) {
                      setSplitSelection(new Map());
                    } else {
                      const all = new Map<number, number>();
                      order.items.forEach((item, i) =>
                        all.set(i, item.quantity),
                      );
                      setSplitSelection(all);
                    }
                  }}
                  className="h-4 w-4 rounded border-line text-brand focus:ring-brand/30"
                />
              );
            },
            cell: ({
              row,
            }: {
              row: { index: number; original: OrderItem };
            }) => {
              const idx =
                order?.items.findIndex(
                  (item) =>
                    item.productId === row.original.productId &&
                    item.unitPrice === row.original.unitPrice,
                ) ?? row.index;
              const isSelected = splitSelection.has(idx);
              const selectedQty = splitSelection.get(idx) ?? 0;
              const maxQty = row.original.quantity;

              // Cuando hay pagos previos: marcar items como pagados progresivamente
              if (previousPaymentsTotal > 0 && order) {
                let accumulated = 0;
                for (let i = 0; i < order.items.length; i++) {
                  const item = order.items[i];
                  accumulated += item.unitPrice * item.quantity;
                  if (i === idx) {
                    const isPaid = accumulated <= previousPaymentsTotal;
                    if (isPaid) {
                      return (
                        <span
                          className="text-[10px] text-ok font-medium"
                          title="Ya pagado"
                        >
                          ✓ Pagado
                        </span>
                      );
                    }
                    break;
                  }
                }
              }

              return (
                <div className="flex flex-col items-center gap-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleSplitToggleItem(idx, maxQty)}
                    className="h-4 w-4 rounded border-line text-brand focus:ring-brand/30"
                  />
                  {isSelected && maxQty > 1 && (
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() =>
                          handleSplitQtyChange(idx, selectedQty - 1, maxQty)
                        }
                        className="h-5 w-5 flex items-center justify-center rounded bg-elevated text-xs font-bold hover:bg-elevated"
                      >
                        -
                      </button>
                      <span className="text-xs font-medium min-w-[1.2rem] text-center">
                        {selectedQty}
                      </span>
                      <button
                        onClick={() =>
                          handleSplitQtyChange(idx, selectedQty + 1, maxQty)
                        }
                        className="h-5 w-5 flex items-center justify-center rounded bg-elevated text-xs font-bold hover:bg-elevated"
                        disabled={selectedQty >= maxQty}
                      >
                        +
                      </button>
                    </div>
                  )}
                </div>
              );
            },
          } as ColumnDef<OrderItem>,
        ]
      : []),
    {
      accessorKey: 'name',
      header: 'PRODUCTO',
      cell: ({ row }) => (
        <div className="font-medium text-content">
          <div className="flex items-center gap-2">
            <span>{row.original.name}</span>
            {row.original.customizations && (
              <span className="text-accent text-xs">⚙️</span>
            )}
          </div>

          {/* Personalizaciones */}
          {row.original.customizations && (
            <div className="mt-2 space-y-1">
              {/* Ingredientes removidos */}
              {row.original.customizations.removedIngredients.length > 0 && (
                <div className="text-xs text-danger">
                  🚫 Sin:{' '}
                  {row.original.customizations.removedIngredients.length}{' '}
                  ingrediente(s)
                </div>
              )}
              {/* Adicionales */}
              {row.original.customizations.addedExtras.length > 0 && (
                <div className="text-xs text-accent">
                  ⭐ +{row.original.customizations.addedExtras.length} extra(s)
                  {row.original.customizations.addedExtras.map((extra, idx) => (
                    <div key={idx} className="ml-3">
                      • {extra.name} x{extra.quantity} (+$
                      {(extra.price * extra.quantity).toFixed(2)})
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Notas */}
          {row.original.notes && (
            <div className="mt-1 text-xs text-dim italic">
              📝 {row.original.notes}
            </div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'unitPrice',
      header: 'PRECIO',
      cell: ({ row }) => (
        <div>
          <span className="font-medium">
            ${row.original.unitPrice.toFixed(2)}
          </span>
          {row.original.customizations &&
            row.original.customizations.customizationPrice > 0 && (
              <div className="text-xs text-accent">
                (+${row.original.customizations.customizationPrice.toFixed(2)})
              </div>
            )}
        </div>
      ),
    },
    {
      accessorKey: 'quantity',
      header: 'CANT',
      cell: ({ row }) => {
        const itemIndex =
          order?.items.findIndex(
            (item) =>
              item.productId === row.original.productId &&
              item.unitPrice === row.original.unitPrice,
          ) ?? -1;

        return (
          <div className="flex items-center justify-center gap-1">
            <button
              onClick={() =>
                handleUpdateQuantity(itemIndex, row.original.quantity - 1)
              }
              className="flex h-6 w-6 items-center justify-center rounded-full bg-elevated text-sm font-bold hover:bg-elevated"
              disabled={row.original.quantity <= 1}
            >
              -
            </button>
            <span className="text-center font-medium min-w-[2rem]">
              {row.original.quantity}
            </span>
            <button
              onClick={() =>
                handleUpdateQuantity(itemIndex, row.original.quantity + 1)
              }
              className="flex h-6 w-6 items-center justify-center rounded-full bg-elevated text-sm font-bold hover:bg-elevated"
            >
              +
            </button>
          </div>
        );
      },
    },
    {
      accessorKey: 'subtotal',
      header: 'SUBTOTAL',
      cell: ({ row }) => {
        const itemIndex =
          order?.items.findIndex(
            (item) =>
              item.productId === row.original.productId &&
              item.unitPrice === row.original.unitPrice,
          ) ?? -1;

        return (
          <div className="flex items-center justify-end gap-2 text-right">
            <span className="font-semibold">
              ${(row.original.unitPrice * row.original.quantity).toFixed(2)}
            </span>
            <button
              onClick={() => handleRemoveItem(itemIndex)}
              className="rounded p-1 text-danger hover:bg-danger/10 hover:text-danger"
              title="Eliminar item"
            >
              🗑️
            </button>
          </div>
        );
      },
    },
  ];

  // Guardamos la firma del prefill aplicado, no solo un boolean. Si el ref
  // fuera boolean y el primer render de React Query devolviera un snapshot
  // cacheado sin `pendingPayments`, el flag quedaria en true y el refetch
  // posterior con los datos reales nunca pre-llenaria el form.
  const prefilledSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    const loadOrder = async () => {
      try {
        if (!order) {
          setLoading(true);
          return;
        }

        // Proteccion: no permitir editar ordenes ya pagadas
        if (order.paymentStatus === PaymentStatusEnum.PAID) {
          router.push(`/private/pos/receipt/${orderId}`);
          return;
        }

        // Pre-llenar datos del mesonero si la orden viene con PENDING_VERIFICATION.
        // La firma incluye los datos de pago para que si el server manda una
        // version sin pendingPayments y luego una con, el prefill se reintente.
        const prefillSignature = `${order.id}|${order.paymentStatus}|${order.pendingPayments?.length ?? 0}|${order.paymentMethod ?? ''}`;
        if (
          prefilledSignatureRef.current !== prefillSignature &&
          order.paymentStatus === PaymentStatusEnum.PENDING_VERIFICATION
        ) {
          prefilledSignatureRef.current = prefillSignature;
          // Caso 1: La orden tiene pendingPayments (array de pagos del mesonero)
          if (order.pendingPayments && order.pendingPayments.length > 0) {
            const methods = order.pendingPayments.map((pp) => pp.method);
            const uniqueMethods = [...new Set(methods)];
            setSelectedPaymentMethods(uniqueMethods);

            const newAmounts: Record<PaymentMethodEnum, string> = {
              ...paymentAmounts,
            };
            const newRefs: Record<PaymentMethodEnum, string> = {
              ...paymentReferences,
            };
            const orderBcvRate = order.bcvRate || 1;

            // Metodos donde paymentAmounts espera Bs
            const bsMethods = new Set([
              PaymentMethodEnum.CASH_BS,
              PaymentMethodEnum.CARD,
            ]);

            // Pre-llenar cardPayments para tarjetas
            const pendingCardPayments: CardPaymentEntry[] = [];

            for (const pp of order.pendingPayments) {
              // Determinar el valor correcto segun lo que espera el campo
              const valueForField = bsMethods.has(pp.method)
                ? pp.amountBs // CASH_BS y CARD: valor en Bs
                : bsToUsd(pp.amountBs, orderBcvRate); // CASH_USD, TRANSFER, PAGO_MOVIL: valor en USD

              const existing = parseFloat(newAmounts[pp.method] || '0');
              newAmounts[pp.method] = (existing + valueForField).toFixed(2);

              if (pp.reference) {
                newRefs[pp.method] = pp.reference;
              }

              // Pre-llenar cardPayments (la UI de tarjeta usa este state, no paymentAmounts)
              if (pp.method === PaymentMethodEnum.CARD) {
                pendingCardPayments.push({
                  amount: pp.amountBs.toFixed(2),
                  reference: pp.reference ?? '',
                });
              }

              // Pre-llenar datos de pago movil del primer entry que sea PAGO_MOVIL
              if (
                pp.method === PaymentMethodEnum.PAGO_MOVIL &&
                pp.pagoMovilPhone
              ) {
                setPagoMovilData((prev) => ({
                  ...prev,
                  amount: pp.amountBs.toFixed(2),
                  reference: pp.reference ?? prev.reference,
                  phone: pp.pagoMovilPhone ?? prev.phone,
                  cedula: pp.pagoMovilCedula ?? prev.cedula,
                  banco: pp.pagoMovilBanco ?? prev.banco,
                }));
              }
            }

            if (pendingCardPayments.length > 0) {
              setCardPayments(pendingCardPayments);
            }

            setPaymentAmounts(newAmounts);
            setPaymentReferences(newRefs);
          }
          // Caso 2: Pago simple con paymentMethod directo (legacy / pago unico)
          else if (order.paymentMethod) {
            setSelectedPaymentMethods([order.paymentMethod]);
            if (order.paymentReference) {
              setPaymentReferences((prev) => ({
                ...prev,
                [order.paymentMethod!]: order.paymentReference!,
              }));
            }
            if (order.paymentAmountBs) {
              setPaymentAmounts((prev) => ({
                ...prev,
                [order.paymentMethod!]: order.paymentAmountBs!.toFixed(2),
              }));
              // Pre-llenar cardPayments para tarjeta legacy
              if (order.paymentMethod === PaymentMethodEnum.CARD) {
                setCardPayments([
                  {
                    amount: order.paymentAmountBs!.toFixed(2),
                    reference: order.paymentReference ?? '',
                  },
                ]);
              }
            }
            if (order.paymentMethod === PaymentMethodEnum.PAGO_MOVIL) {
              setPagoMovilData((prev) => ({
                ...prev,
                amount: order.paymentAmountBs?.toFixed(2) ?? prev.amount,
                reference: order.paymentReference ?? prev.reference,
                phone: order.pagoMovilPhone ?? prev.phone,
                cedula: order.pagoMovilCedula ?? prev.cedula,
                banco: order.pagoMovilBanco ?? prev.banco,
              }));
            }
          }

          // Pre-llenar propina si la orden ya tiene una (viene del mobile o de
          // un envio previo). El mobile la guarda en USD (order.tipAmount).
          // Como en mobile se ingresa en Bs, mostramos el equivalente en Bs en
          // el input custom para que el cajero lo vea como lo escribio el
          // mesonero, en vez de un preset USD que no coincida.
          const orderRate = order.bcvRate || 1;
          if ((order.tipAmount ?? 0) > 0) {
            const tipUsd = order.tipAmount ?? 0;
            const presetMatch = [1, 2, 3, 5].find(
              (p) => Math.abs(p - tipUsd) < 0.005,
            );
            if (presetMatch !== undefined) {
              setSelectedTip(presetMatch);
              setTipAmount(presetMatch);
              setCustomTipBs('');
              setShowCustomTip(false);
            } else {
              const tipBs =
                orderRate > 0 ? +(tipUsd * orderRate).toFixed(2) : 0;
              setCustomTipBs(tipBs > 0 ? tipBs.toFixed(2) : '');
              setSelectedTip(null);
              setShowCustomTip(true);
              setTipAmount(tipUsd);
            }
          }
        }
      } catch {
        // console.error('Error loading order:', error);
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    orderId,
    order?.id,
    order?.paymentStatus,
    order?.pendingPayments?.length,
    order?.paymentMethod,
    router,
  ]);

  // Pre-llenar la propina cuando la orden ya tiene tipAmount, sin importar el
  // paymentStatus. El pre-fill general (linea ~717) solo corre si la orden esta
  // en PENDING_VERIFICATION; si la orden quedo PARTIAL despues de un cobro
  // incompleto, el cajero no veia la propina al volver a abrir el formulario.
  // Usamos un ref para que solo se ejecute una vez por orden y no sobreescriba
  // si el cajero ya editó el campo manualmente.
  const tipPrefilledForOrderRef = useRef<string | null>(null);
  useEffect(() => {
    if (!order) return;
    const tipUsd = order.tipAmount ?? 0;
    if (tipUsd <= 0) return;
    if (tipPrefilledForOrderRef.current === order.id) return;
    if (tipAmount > 0) return; // ya cargado por el flujo principal o por el cajero
    tipPrefilledForOrderRef.current = order.id;
    const orderRate = order.bcvRate || 1;
    const presetMatch = [1, 2, 3, 5].find((p) => Math.abs(p - tipUsd) < 0.005);
    if (presetMatch !== undefined) {
      setSelectedTip(presetMatch);
      setTipAmount(presetMatch);
      setCustomTipBs('');
      setShowCustomTip(false);
    } else {
      const tipBs = orderRate > 0 ? +(tipUsd * orderRate).toFixed(2) : 0;
      setCustomTipBs(tipBs > 0 ? tipBs.toFixed(2) : '');
      setSelectedTip(null);
      setShowCustomTip(true);
      setTipAmount(tipUsd);
    }
  }, [order, tipAmount]);

  // Cargar info de crédito socio cuando la orden tiene associateNumber
  useEffect(() => {
    if (!order?.associateNumber) return;

    const loadMemberCredit = async () => {
      setIsLoadingCredit(true);
      try {
        const res = await fetch(`/api/members/${order.associateNumber}`);
        if (!res.ok) return;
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
        };
        if (!json.success || !json.member) return;

        const {
          creditLimit,
          creditUsed,
          creditAvailable,
          creditMonthsPaid,
          nombre,
        } = json.member;
        if (creditLimit === 0) return; // Sin crédito asignado

        setMemberCredit({
          associateNumber: order.associateNumber,
          nombre,
          creditLimit,
          creditUsed,
          creditAvailable,
          creditMonthsPaid,
        });

        // Calcular monto elegible (items que no son de categorías de alcohol)
        // Necesitamos consultar las categorías de cada producto
        const uniqueProductIds = [
          ...new Set(order.items.map((i) => i.productId)),
        ];
        const productDocs = uniqueProductIds
          .map((id) => productsData.find((p) => p.id === id))
          .filter((p) => p !== undefined);
        const alcoholProductIds = new Set<string>();
        productDocs.forEach((p) => {
          if (p && ALCOHOL_CATEGORY_IDS.has(p.categoryId)) {
            alcoholProductIds.add(p.id);
          }
        });

        const eligible = order.items.reduce((sum, item) => {
          if (alcoholProductIds.has(item.productId)) return sum;
          return sum + item.unitPrice * item.quantity;
        }, 0);

        setEligibleCreditAmount(Math.min(eligible, creditAvailable));
      } catch (err) {
        console.warn('[memberCredit] Error cargando crédito:', err);
      } finally {
        setIsLoadingCredit(false);
      }
    };

    void loadMemberCredit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.associateNumber, order?.items]);

  // Función para cargar tasa BCV con sistema de caché
  const loadBcvRate = async () => {
    setLoadingRate(true);
    try {
      const response = await fetch('/api/bcv-rate');
      const data = await response.json();
      console.log('📊 Respuesta BCV:', data);

      // Si la respuesta es exitosa, guardar en caché y usar
      if (data.success && data.rate) {
        setBcvRate(data.rate);
        saveBcvRateToCache(data.rate, data.sourceDetail || data.source);
        setIsUsingDefaultRate(false);
        console.log(
          `✅ Tasa BCV actualizada: ${data.rate} desde ${data.sourceDetail || data.source}`,
        );
      } else {
        // Si falla la API, intentar usar el caché
        const cachedRate = getBcvRateFromCache();
        if (cachedRate) {
          setBcvRate(cachedRate.rate);
          setIsUsingDefaultRate(true);
          console.warn(
            `⚠️ Usando tasa del caché: ${cachedRate.rate} (guardada el ${cachedRate.date})`,
          );

          // Mostrar toast informativo sobre el caché
          if (!bcvToastShownRef.current) {
            bcvToastShownRef.current = true;
            toast.warning({
              title: 'Tasa BCV desde caché',
              description: `Usando última tasa conocida: ${cachedRate.rate} (${cachedRate.date})`,
            });
          }
        } else {
          // Si no hay caché, usar valor hardcoded muy alto para alertar
          const emergencyRate = 50.0;
          setBcvRate(emergencyRate);
          setIsUsingDefaultRate(true);
          console.error(
            '❌ No hay tasa disponible, usando valor de emergencia',
          );

          if (!bcvToastShownRef.current) {
            bcvToastShownRef.current = true;
            toast.error({
              title: 'Sin tasa BCV disponible',
              description: `Usando valor de emergencia: ${emergencyRate}. Edita manualmente.`,
            });
          }
        }
      }
    } catch (error) {
      console.error('❌ Error cargando tasa BCV:', error);

      // Intentar usar caché en caso de error de red
      const cachedRate = getBcvRateFromCache();
      if (cachedRate) {
        setBcvRate(cachedRate.rate);
        setIsUsingDefaultRate(true);
        console.warn(`⚠️ Error de red, usando caché: ${cachedRate.rate}`);

        if (!bcvToastShownRef.current) {
          bcvToastShownRef.current = true;
          toast.warning({
            title: 'Sin conexión',
            description: `Usando tasa guardada: ${cachedRate.rate} (${cachedRate.date})`,
          });
        }
      } else {
        // Sin caché disponible, usar valor de emergencia
        const emergencyRate = 50.0;
        setBcvRate(emergencyRate);
        setIsUsingDefaultRate(true);

        if (!bcvToastShownRef.current) {
          bcvToastShownRef.current = true;
          toast.error({
            title: 'Error de conexión',
            description: `No hay tasa disponible. Usando ${emergencyRate}. Edita manualmente.`,
          });
        }
      }
    } finally {
      setLoadingRate(false);
    }
  };

  const handleRefreshBcvRate = () => {
    // Resetear el ref para permitir mostrar toast en actualización manual
    bcvToastShownRef.current = false;
    void loadBcvRate();
  };

  const handleEditRateStart = () => {
    setTempRateValue(bcvRate.toString());
    setIsEditingRate(true);
  };

  const handleEditRateCancel = () => {
    setIsEditingRate(false);
    setTempRateValue('');
  };

  const handleEditRateSave = () => {
    const numericValue = parseFloat(tempRateValue);
    if (!isNaN(numericValue) && numericValue > 0) {
      setBcvRate(numericValue);
      setIsUsingDefaultRate(false);
      setIsEditingRate(false);
      setTempRateValue('');
      toast.success({
        title: 'Tasa actualizada',
        description: `Nueva tasa BCV: ${numericValue.toFixed(2)}`,
      });
    } else {
      toast.error({
        title: 'Valor inválido',
        description: 'Ingrese un valor numérico válido mayor a 0',
      });
    }
  };

  // Cargar tasa BCV y pagos móviles verificados al montar el componente
  useEffect(() => {
    let mounted = true;

    const loadData = async () => {
      if (mounted) {
        await loadVerifiedPagoMoviles();
      }
    };

    void loadData();

    return () => {
      mounted = false;
    };
  }, [orderId]);

  // Cargar pagos móviles verificados para esta orden
  const loadVerifiedPagoMoviles = async () => {
    try {
      const orderPagoMoviles = await api.get<PagoMovil[]>('/api/pago-movil', {
        orderId,
        status: 'verified',
      });
      setVerifiedPagoMoviles(orderPagoMoviles);

      // Si hay pagos móviles verificados, actualizar el monto total
      if (orderPagoMoviles.length > 0) {
        const totalPagoMovil = orderPagoMoviles.reduce(
          (sum, pm) => sum + pm.expectedAmount,
          0,
        );
        setPaymentAmounts((prev) => ({
          ...prev,
          [PaymentMethodEnum.PAGO_MOVIL]: totalPagoMovil.toString(),
        }));
        setSelectedPaymentMethods((prev) => {
          if (!prev.includes(PaymentMethodEnum.PAGO_MOVIL)) {
            return [...prev, PaymentMethodEnum.PAGO_MOVIL];
          }
          return prev;
        });
      }
    } catch (error) {
      console.error('Error loading verified pago moviles:', error);
    }
  };

  // Cargar cuentas por cobrar cuando se selecciona un cliente
  useEffect(() => {
    const loadCustomerReceivables = async () => {
      if (!selectedCustomer?.id) {
        setCustomerReceivables([]);
        setShowReceivables(false);
        return;
      }

      try {
        const receivables = await getCustomerReceivables(selectedCustomer.id);
        setCustomerReceivables(receivables);
        setShowReceivables(receivables.length > 0);
      } catch {
        setCustomerReceivables([]);
        setShowReceivables(false);
      }
    };

    loadCustomerReceivables();
  }, [selectedCustomer]);

  // Funciones helper para manejar cuentas por cobrar
  const toggleReceivableSelection = (receivableId: string) => {
    setSelectedReceivables((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(receivableId)) {
        newSet.delete(receivableId);
      } else {
        newSet.add(receivableId);
      }
      return newSet;
    });
  };

  const calculateSelectedReceivablesTotal = (): number => {
    return customerReceivables
      .filter((r) => selectedReceivables.has(r.id))
      .reduce((sum, r) => sum + (r.amount - r.paidAmount), 0);
  };

  // Calcular el total en bolívares
  // Si estamos dividiendo cuenta Y NO hay pagos previos, usar el subtotal parcial
  // Si hay pagos previos, el split solo es visual — el restante siempre es total - pagado
  const effectiveTotal = (() => {
    if (
      splitMode &&
      splitSubtotal !== null &&
      order &&
      previousPaymentsTotal === 0
    ) {
      const serviceCharge = order.waiterId ? splitSubtotal * 0.1 : 0;
      return splitSubtotal + serviceCharge;
    }
    return order ? order.total : 0;
  })();

  const totalOrderAndTip = effectiveTotal + tipAmount;
  const selectedReceivablesTotal = calculateSelectedReceivablesTotal();
  const totalWithTip = totalOrderAndTip + selectedReceivablesTotal;
  const remainingToPay = Math.max(
    0,
    totalWithTip - previousPaymentsTotal - appliedMemberCredit,
  );
  const totalInBs = totalWithTip * bcvRate;
  const remainingInBs = remainingToPay * bcvRate;

  // Función helper para crear factura automáticamente
  // Retorna la factura creada (con id) o null si falla
  const createInvoiceForOrder = async (
    order: Order,
    paymentStatus: PaymentStatusEnum,
  ): Promise<Invoice | null> => {
    try {
      // Determinar el tipo de pago principal
      let paymentType: PaymentTypeEnum = PaymentTypeEnum.CASH;
      if (selectedPaymentMethods.includes(PaymentMethodEnum.CARD)) {
        paymentType = PaymentTypeEnum.CARD;
      } else if (selectedPaymentMethods.includes(PaymentMethodEnum.TRANSFER)) {
        paymentType = PaymentTypeEnum.TRANSFER;
      } else if (
        selectedPaymentMethods.includes(PaymentMethodEnum.PAGO_MOVIL)
      ) {
        paymentType = PaymentTypeEnum.PAYMOBIL;
      }

      // Determinar el estado de la factura
      let invoiceStatus: InvoiceStatusEnum;
      let paidAt: Date | undefined;
      switch (paymentStatus) {
        case PaymentStatusEnum.PAID:
          invoiceStatus = InvoiceStatusEnum.PAID;
          paidAt = new Date();
          break;
        case PaymentStatusEnum.PARTIAL:
          invoiceStatus = InvoiceStatusEnum.PARTIALLY_PAID;
          break;
        case PaymentStatusEnum.PENDING:
          invoiceStatus = InvoiceStatusEnum.PENDING;
          break;
        default:
          invoiceStatus = InvoiceStatusEnum.PENDING;
      }

      // Generar número de factura único
      const invoiceNumber = `FAC-${Date.now().toString().slice(-8)}-${order.id.slice(-4).toUpperCase()}`;

      // Calcular totales
      const subtotal = order.subtotal || 0;
      const serviceChargeAmount = order.serviceCharge || 0;
      const tax = order.tax || 0;
      const total = totalWithTip;

      // Crear items de la factura basados en los items de la orden
      const invoiceItems =
        order.items?.map((item) => ({
          productId: item.productId,
          name: item.name,
          description: item.notes || item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.quantity * item.unitPrice,
          notes: item.notes || undefined,
        })) || [];

      // Datos del cobro original (mesonero via APK) — se persisten en la factura
      // para tener trazabilidad del Pago Movil/comprobante/referencia.
      const pagoMovilPending = order.pendingPayments?.find(
        (pp) => pp.method === PaymentMethodEnum.PAGO_MOVIL,
      );
      const allProofUrls = [
        ...(order.paymentProofUrls ?? []),
        ...(order.pendingPayments?.flatMap((pp) => pp.proofUrls ?? []) ?? []),
      ].filter(Boolean);

      const invoiceData: Omit<Invoice, 'id'> = {
        invoiceNumber,
        orderId: order.id,
        customerId: selectedCustomer?.id || order.customerId || '',
        customerName: selectedCustomer?.name || 'Cliente no especificado',
        customerRif: selectedCustomer?.rif || undefined,
        subtotal,
        serviceCharge: serviceChargeAmount,
        tax,
        total,
        tip: tipAmount > 0 ? tipAmount : undefined,
        totalAmount: totalWithTip, // Campo legacy, mantener por compatibilidad

        // Configuración
        paymentType,
        currency: CurrencyEnum.USD,
        status: invoiceStatus,

        // Fechas
        createdAt: new Date(),
        updatedAt: new Date(),
        dueDate:
          paymentStatus === PaymentStatusEnum.PENDING
            ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 días para pagos pendientes
            : undefined,
        paidAt,

        // Información adicional
        notes:
          [
            tipAmount > 0 ? `Propina: $${tipAmount.toFixed(2)}` : null,
            appliedMemberCredit > 0
              ? `Crédito socio #${memberCredit?.associateNumber ?? ''}: -$${appliedMemberCredit.toFixed(2)}`
              : null,
          ]
            .filter(Boolean)
            .join(' | ') || undefined,
        items: invoiceItems,

        // Datos de cobro preservados
        ...(order.paymentReference && {
          paymentReference: order.paymentReference,
        }),
        ...(order.bcvRate && { bcvRate: order.bcvRate }),
        ...(order.paymentAmountBs && {
          paymentAmountBs: order.paymentAmountBs,
        }),
        ...(allProofUrls.length > 0 && { paymentProofUrls: allProofUrls }),
        ...((order.pagoMovilPhone || pagoMovilPending?.pagoMovilPhone) && {
          pagoMovilPhone:
            order.pagoMovilPhone ?? pagoMovilPending?.pagoMovilPhone,
        }),
        ...((order.pagoMovilCedula || pagoMovilPending?.pagoMovilCedula) && {
          pagoMovilCedula:
            order.pagoMovilCedula ?? pagoMovilPending?.pagoMovilCedula,
        }),
        ...((order.pagoMovilBanco || pagoMovilPending?.pagoMovilBanco) && {
          pagoMovilBanco:
            order.pagoMovilBanco ?? pagoMovilPending?.pagoMovilBanco,
        }),
      };

      const created = await createInvoice.mutateAsync(invoiceData);
      return created as Invoice;
    } catch (error) {
      // No lanzamos el error para no interrumpir el flujo de pago
      console.error('[createInvoiceForOrder] Error al crear factura:', error);
      return null;
    }
  };

  // Envia la factura/precuenta por WhatsApp al cliente si tiene telefono valido.
  // No bloquea el flujo si falla — solo muestra toast de aviso.
  const notifyCustomerWhatsApp = async (
    invoice: Invoice | null,
  ): Promise<void> => {
    if (!invoice) return;
    if (!selectedCustomer?.phone) return; // Sin telefono, skip silencioso
    try {
      const { sendInvoiceWhatsApp } = await import(
        '@/services/whatsapp/sendInvoiceWhatsApp'
      );
      const result = await sendInvoiceWhatsApp(invoice, selectedCustomer);
      if (result.success) {
        toast.success({
          title: 'WhatsApp enviado',
          description: `Factura enviada a ${selectedCustomer.name}`,
        });
      } else {
        console.warn('[WhatsApp] No se pudo enviar:', result.error);
      }
    } catch (err) {
      console.error('[WhatsApp] Error inesperado:', err);
    }
  };

  // Calcular el total pagado en USD equivalente
  // Usa aritmética en Bs para evitar errores de punto flotante al dividir
  const calculateTotalPaid = (): number => {
    if (bcvRate <= 0) {
      const cashUsd =
        parseFloat(paymentAmounts[PaymentMethodEnum.CASH_USD]) || 0;
      const transfer =
        parseFloat(paymentAmounts[PaymentMethodEnum.TRANSFER]) || 0;
      const pagoMovil =
        parseFloat(paymentAmounts[PaymentMethodEnum.PAGO_MOVIL]) || 0;
      const pagoMovilManual =
        parseFloat(paymentAmounts[PaymentMethodEnum.PAGO_MOVIL_MANUAL]) || 0;
      return (
        Math.round((cashUsd + transfer + pagoMovil + pagoMovilManual) * 100) /
        100
      );
    }
    // Convertir el total pagado en Bs a USD de una sola vez
    return bsToUsd(calculateTotalPaidInBs(), bcvRate);
  };

  // Calcula el total pagado en Bs directamente (sin convertir a USD)
  // Evita la pérdida de precisión al dividir Bs / tasa BCV
  const calculateTotalPaidInBs = (): number => {
    const cashBs = parseFloat(paymentAmounts[PaymentMethodEnum.CASH_BS]) || 0;
    const cashUsd = parseFloat(paymentAmounts[PaymentMethodEnum.CASH_USD]) || 0;
    const totalCardBs = getTotalCardAmount(); // Suma de todas las tarjetas
    const transfer =
      parseFloat(paymentAmounts[PaymentMethodEnum.TRANSFER]) || 0;
    const pagoMovil =
      parseFloat(paymentAmounts[PaymentMethodEnum.PAGO_MOVIL]) || 0;
    const pagoMovilManual =
      parseFloat(paymentAmounts[PaymentMethodEnum.PAGO_MOVIL_MANUAL]) || 0;
    // cashBs y cardBs ya están en Bs; el resto (USD) se convierten a Bs
    return (
      cashBs +
      totalCardBs +
      (cashUsd + transfer + pagoMovil + pagoMovilManual) * bcvRate
    );
  };

  // Verifica si el pago cubre el total restante (descontando pagos previos),
  // comparando en Bs para evitar el error de redondeo al convertir Bs→USD→Bs
  const isPaymentComplete = (): boolean => {
    if (bcvRate <= 0) return calculateTotalPaid() >= remainingToPay;
    const totalPaidInBs = calculateTotalPaidInBs();
    const totalDueInBs = remainingToPay * bcvRate;
    // Tolerancia de 2 Bs para errores de redondeo en doble conversión Bs→USD→Bs
    return totalPaidInBs >= totalDueInBs - 2;
  };

  // Manejar selección de métodos de pago
  const handlePaymentMethodToggle = (method: PaymentMethodEnum) => {
    setSelectedPaymentMethods((prev) => {
      if (prev.includes(method)) {
        // Remover método y limpiar su monto y referencia
        setPaymentAmounts((prevAmounts) => ({
          ...prevAmounts,
          [method]: '',
        }));
        setPaymentReferences((prevRefs) => ({
          ...prevRefs,
          [method]: '',
        }));
        // Resetear tarjetas si se deselecciona CARD
        if (method === PaymentMethodEnum.CARD) {
          setCardPayments([{ amount: '', reference: '' }]);
        }
        return prev.filter((m) => m !== method);
      } else {
        // Agregar método
        if (
          method === PaymentMethodEnum.PAGO_MOVIL ||
          method === PaymentMethodEnum.PAGO_MOVIL_MANUAL
        ) {
          // Calcular monto restante en Bs directamente (sin round-trip USD→Bs)
          const remainingBsRaw =
            bcvRate > 0 ? totalWithTip * bcvRate - calculateTotalPaidInBs() : 0;
          const remainingBS =
            remainingBsRaw > 2 ? remainingBsRaw.toFixed(2) : '0.00';

          // Establecer monto por defecto en bolívares
          setPagoMovilData((prev) => ({
            ...prev,
            amount: remainingBS,
          }));

          // Pre-seleccionar el modo segun el metodo
          setPagoMovilMode(
            method === PaymentMethodEnum.PAGO_MOVIL_MANUAL ? 'manual' : 'auto',
          );
          setShowPagoMovilModal(true);
          // No agregamos al state aun; se agregara cuando el modal confirme
          return prev;
        }

        // Pre-llenar monto por defecto con lo que falta por pagar
        // CASH_BS, CARD: Bs — CASH_USD, TRANSFER: USD
        const bsMethods: PaymentMethodEnum[] = [
          PaymentMethodEnum.CASH_BS,
          PaymentMethodEnum.CARD,
        ];
        const isBsMethod = bsMethods.includes(method);
        const remainingBsRaw =
          bcvRate > 0 ? totalWithTip * bcvRate - calculateTotalPaidInBs() : 0;
        const remainingUsdRaw = totalWithTip - calculateTotalPaid();
        const defaultAmount = isBsMethod
          ? remainingBsRaw > 0.01
            ? remainingBsRaw.toFixed(2)
            : ''
          : remainingUsdRaw > 0.01
            ? remainingUsdRaw.toFixed(2)
            : '';

        if (method === PaymentMethodEnum.CARD) {
          // CARD usa cardPayments (multiples tarjetas posibles)
          setCardPayments([{ amount: defaultAmount, reference: '' }]);
        } else if (defaultAmount) {
          setPaymentAmounts((prevAmounts) => ({
            ...prevAmounts,
            [method]: defaultAmount,
          }));
        }

        return [...prev, method];
      }
    });
  };

  // Manejar cambio de monto para un método específico
  const handleAmountChange = (method: PaymentMethodEnum, value: string) => {
    setPaymentAmounts((prev) => ({
      ...prev,
      [method]: value,
    }));
  };

  // Manejar cambio de referencia para un método específico
  const handleReferenceChange = (method: PaymentMethodEnum, value: string) => {
    setPaymentReferences((prev) => ({
      ...prev,
      [method]: value,
    }));
  };

  // Manejar modal de Pago Móvil con verificación asíncrona
  const handlePagoMovilSubmit = async () => {
    const { amount, reference, phone, cedula, banco, fechaPago } =
      pagoMovilData;

    // Validaciones
    if (!amount || parseFloat(amount) <= 0) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe ingresar un monto válido',
      });
      return;
    }
    if (!reference || reference.trim().length === 0) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe ingresar la referencia del pago',
      });
      return;
    }
    if (!phone || phone.length < 10) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe ingresar un número de teléfono válido',
      });
      return;
    }
    if (!cedula || cedula.trim().length < 4) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe ingresar la cédula del pagador (ej: V12345678)',
      });
      return;
    }
    if (!banco) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe seleccionar el banco origen',
      });
      return;
    }
    if (!fechaPago || !/^\d{4}-\d{2}-\d{2}$/.test(fechaPago)) {
      toast.error({
        title: 'Error de validación',
        description: 'Debe ingresar la fecha del pago',
      });
      return;
    }

    if (!order) return;

    const amountBS = parseFloat(amount).toFixed(2);
    const amountInUSD =
      bcvRate > 0 ? bsToUsd(parseFloat(amountBS), bcvRate).toFixed(2) : '0';

    toast.info({
      title: '🔄 Procesando solicitud',
      description: `Iniciando verificación de Ref: ${reference}`,
      duration: 15000,
    });

    _setIsVerifyingPayment(true);

    try {
      // Verificar duplicados (CRÍTICO para evitar pérdidas en caja)
      const { isVerified, existingPayment } =
        await isReferenceAlreadyVerified(reference);

      if (isVerified && existingPayment) {
        _setIsVerifyingPayment(false);
        toast.error({
          title: '🚫 Referencia Ya Verificada',
          description: `La referencia ${reference} ya fue verificada el ${new Date(existingPayment.verificationDate!).toLocaleDateString('es-VE')} por Bs.${existingPayment.expectedAmountBS?.toFixed(2) || 'N/A'}. No se puede usar nuevamente.`,
          duration: 10000,
        });
        toast.warning({
          title: '📋 Detalles del Pago Existente',
          description: `Orden: ${existingPayment.orderId.slice(-8)} | Tel: ${existingPayment.phoneNumber} | USD: $${existingPayment.expectedAmountUSD?.toFixed(2)}`,
          duration: 8000,
        });
        return;
      }

      // Cross-check con coleccion payments (cubre pagos manuales y de tarjeta con misma ref)
      const crossConflict = await isPaymentReferenceUsed(reference, order.id);
      if (crossConflict) {
        _setIsVerifyingPayment(false);
        toast.error({
          title: '🚫 Referencia Duplicada',
          description: `La referencia ${reference} ya fue usada en otro pago (orden ${crossConflict.orderId?.slice(-8) || 'N/A'}, $${crossConflict.amount.toFixed(2)}).`,
          duration: 10000,
        });
        return;
      }

      const existingAnyStatus = await getPagoMovilByReference(reference);
      if (existingAnyStatus && existingAnyStatus.status === 'pending') {
        _setIsVerifyingPayment(false);
        toast.warning({
          title: 'Verificación en Proceso',
          description:
            'Esta referencia ya está siendo verificada. Por favor espere...',
          duration: 6000,
        });
        return;
      }

      // Cerrar modal y limpiar estado
      setShowPagoMovilModal(false);
      setPagoMovilData({
        amount: '',
        reference: '',
        phone: '',
        cedula: '',
        banco: '',
        fechaPago: new Date().toISOString().split('T')[0],
      });

      // Verificar en segundo plano
      verifyPagoMovilInBackground(
        amountInUSD,
        reference,
        phone,
        amountBS,
        cedula,
        banco,
        fechaPago,
      );
    } catch (err) {
      console.error(
        '[PAY] handleVerifyPagoMovil failed for ref',
        reference,
        err,
      );
      _setIsVerifyingPayment(false);
      toast.error({
        title: 'Error al verificar',
        description: `No se pudo iniciar la verificación. ${err instanceof Error ? err.message : 'Intente nuevamente.'}`,
        duration: 5000,
      });
    }
  };

  // Función para verificar Pago Móvil en segundo plano via API BDV
  const verifyPagoMovilInBackground = async (
    amountUSD: string,
    reference: string,
    phone: string,
    amountBS: string,
    cedula: string,
    banco: string,
    fechaPago: string,
  ) => {
    try {
      toast.info({
        title: '🌐 Consultando API BDV',
        description: `Verificando pago Ref: ${reference} con Banco de Venezuela...`,
        duration: 8000,
      });

      let verificationResult;
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const verificationResponse = await fetch('/api/verify-pago-movil', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cedulaPagador: cedula.trim().toUpperCase(),
            telefonoPagador: phone,
            referencia: reference,
            fechaPago: fechaPago,
            importe: amountBS,
            bancoOrigen: banco,
          }),
          signal: controller.signal,
        }).finally(() => clearTimeout(timeoutId));

        verificationResult = await verificationResponse.json();
      } catch (error) {
        verificationResult = {
          success: false,
          found: false,
          amountMatches: false,
          errorMessage:
            error instanceof Error ? error.message : 'Error de conexión',
        };

        if (error instanceof Error && error.name === 'AbortError') {
          toast.warning({
            title: '⏰ Tiempo de espera agotado',
            description:
              'La API BDV tardó más de 30s. El registro se guardó para revisión manual.',
            duration: 8000,
          });
        } else {
          toast.warning({
            title: '🔧 Error de conectividad',
            description:
              'No se pudo conectar a la API BDV. Se guardará para verificación manual.',
            duration: 8000,
          });
        }
      }

      toast.info({
        title: '💾 Guardando resultado',
        description: 'Registrando la verificación en el sistema...',
        duration: 2000,
      });

      if (!order) {
        toast.error({
          title: 'Error',
          description: 'No se encontró la orden.',
        });
        return;
      }

      // Crear registro de PagoMovil con ambos montos
      const pagoMovilData: Omit<PagoMovil, 'id'> = {
        orderId: order.id,
        referenceNumber: reference,
        cedulaPagador: cedula.trim().toUpperCase(),
        bancoOrigen: banco,
        fechaPago,
        expectedAmount: parseFloat(amountUSD), // Legacy field en USD
        expectedAmountBS: parseFloat(amountBS), // Monto en Bolívares
        expectedAmountUSD: parseFloat(amountUSD), // Monto en USD
        actualAmount: verificationResult.actualAmount
          ? parseFloat(verificationResult.actualAmount)
          : undefined,
        actualAmountUSD:
          verificationResult.actualAmount && bcvRate > 0
            ? bsToUsd(parseFloat(verificationResult.actualAmount), bcvRate)
            : undefined,
        phoneNumber: phone,
        status:
          verificationResult.success &&
          verificationResult.found &&
          verificationResult.amountMatches
            ? 'verified'
            : verificationResult.found && !verificationResult.amountMatches
              ? 'amount_mismatch'
              : verificationResult.found
                ? 'not_found'
                : 'error',
        verificationDate: new Date(),
        errorMessage: verificationResult.errorMessage,
        bcvRate: bcvRate, // Guardar la tasa BCV del momento
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await createPagoMovilRecord(pagoMovilData);

      if (
        verificationResult.success &&
        verificationResult.found &&
        verificationResult.amountMatches
      ) {
        // Verificación exitosa - agregar al listado y actualizar el total
        const createdPagoMovil = {
          ...pagoMovilData,
          id: Date.now().toString(),
        } as PagoMovil;
        setVerifiedPagoMoviles((prev) => [...prev, createdPagoMovil]);

        // Actualizar el monto total de pagos móviles en USD
        const currentTotal = parseFloat(
          paymentAmounts[PaymentMethodEnum.PAGO_MOVIL] || '0',
        );
        const newTotal = currentTotal + parseFloat(amountUSD);

        setPaymentAmounts((prev) => ({
          ...prev,
          [PaymentMethodEnum.PAGO_MOVIL]: newTotal.toString(),
        }));

        setSelectedPaymentMethods((prev) => {
          if (!prev.includes(PaymentMethodEnum.PAGO_MOVIL)) {
            return [...prev, PaymentMethodEnum.PAGO_MOVIL];
          }
          return prev;
        });

        setShowPagoMovilModal(false);
        setPagoMovilData({
          amount: '',
          reference: '',
          phone: '',
          cedula: '',
          banco: '',
          fechaPago: new Date().toISOString().split('T')[0],
        });
        toast.success({
          title: '¡Verificación exitosa!',
          description: `Pago Móvil validado: Ref ${reference} por Bs.${amountBS} (${amountUSD} USD)`,
          duration: 6000,
        });

        // Recargar pagos móviles desde Firebase
        await loadVerifiedPagoMoviles();
      } else if (
        verificationResult.found &&
        !verificationResult.amountMatches
      ) {
        // Transacción encontrada pero monto no coincide
        toast.warning({
          title: 'Discrepancia en el monto',
          description: `Se encontró la transacción pero hay diferencias. Esperado: Bs.${amountBS}, Banco: Bs.${verificationResult.actualAmount || 'N/A'}. Contacte al administrador para revisar.`,
          duration: 10000,
        });
      } else if (!verificationResult.found) {
        // Transacción no encontrada
        const errorReasons = [
          'La transacción puede estar pendiente de procesamiento bancario',
          'Verifique que el número de referencia sea correcto',
          'Asegúrese de que la transferencia se realizó desde el teléfono indicado',
          'Puede tomar hasta 24 horas en aparecer en el sistema bancario',
        ];

        toast.error({
          title: 'Transacción no encontrada',
          description: `No se localizó la referencia ${reference}. ${errorReasons[Math.floor(Math.random() * errorReasons.length)]}`,
          duration: 10000,
        });
      } else {
        // Error en la verificación
        const specificError = verificationResult.errorMessage?.includes(
          'NO_MOVEMENTS',
        )
          ? 'No hay movimientos bancarios recientes en la cuenta asociada'
          : verificationResult.errorMessage ||
            'Error desconocido en el sistema de verificación';

        toast.error({
          title: '🔧 Error en la verificación',
          description: specificError,
          duration: 8000,
        });
      }
    } catch (_error) {
      toast.error({
        title: '💥 Error del sistema',
        description:
          'Error interno al procesar la verificación. Contacte al soporte técnico.',
        duration: 8000,
      });
    } finally {
      _setIsVerifyingPayment(false);
      _setCurrentVerificationToast(null);
    }
  };

  const handlePagoMovilCancel = () => {
    setShowPagoMovilModal(false);
    setPagoMovilData({
      amount: '',
      reference: '',
      phone: '',
      cedula: '',
      banco: '',
      fechaPago: new Date().toISOString().split('T')[0],
    });

    // Si no hay monto, remover el método de los seleccionados
    if (!paymentAmounts[PaymentMethodEnum.PAGO_MOVIL]) {
      setSelectedPaymentMethods((prev) =>
        prev.filter((m) => m !== PaymentMethodEnum.PAGO_MOVIL),
      );
    }
  };

  // Pago Móvil Manual (sin verificación BDV, como el mobile)
  const handlePagoMovilManualSubmit = async () => {
    const { amount, reference } = pagoMovilData;

    if (!amount || parseFloat(amount) <= 0) {
      toast.error({ title: 'Error', description: 'Ingrese un monto válido' });
      return;
    }
    if (!reference || reference.trim().length === 0) {
      toast.error({
        title: 'Error',
        description: 'Ingrese la referencia del pago',
      });
      return;
    }

    // Validar que la referencia no este duplicada en otro pago
    try {
      const conflict = await isPaymentReferenceUsed(reference, order?.id);
      if (conflict) {
        toast.error({
          title: '🚫 Referencia duplicada',
          description: `La referencia ${reference} ya fue registrada en otro pago (orden ${conflict.orderId?.slice(-8) || 'N/A'}, $${conflict.amount.toFixed(2)}). No puede usarse de nuevo.`,
          duration: 10000,
        });
        return;
      }
    } catch (err) {
      console.error(
        '[PAY] isPaymentReferenceUsed (manual) failed for ref',
        reference,
        err,
      );
      toast.error({
        title: 'Error al validar referencia',
        description: `No se pudo verificar si la referencia existe. ${err instanceof Error ? err.message : 'Intente nuevamente.'}`,
      });
      return;
    }

    const amountBS = parseFloat(amount).toFixed(2);
    const amountInUSD =
      bcvRate > 0 ? bsToUsd(parseFloat(amountBS), bcvRate) : 0;

    // Registrar como PAGO_MOVIL_MANUAL (sin verificacion API)
    setPaymentAmounts((prev) => {
      const existing = parseFloat(
        prev[PaymentMethodEnum.PAGO_MOVIL_MANUAL] || '0',
      );
      return {
        ...prev,
        [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: (existing + amountInUSD).toFixed(
          2,
        ),
      };
    });
    setPaymentReferences((prev) => ({
      ...prev,
      [PaymentMethodEnum.PAGO_MOVIL_MANUAL]: reference,
    }));

    if (!selectedPaymentMethods.includes(PaymentMethodEnum.PAGO_MOVIL_MANUAL)) {
      setSelectedPaymentMethods((prev) => [
        ...prev,
        PaymentMethodEnum.PAGO_MOVIL_MANUAL,
      ]);
    }

    toast.success({
      title: 'Pago Móvil Manual registrado',
      description: `Ref: ${reference} — Bs.${amountBS} ($${amountInUSD.toFixed(2)})`,
    });

    setShowPagoMovilModal(false);
    setPagoMovilData({
      amount: '',
      reference: '',
      phone: '',
      cedula: '',
      banco: '',
      fechaPago: new Date().toISOString().split('T')[0],
    });
  };

  // Imprimir precuenta
  const handlePrintPrecuenta = async () => {
    if (!order) return;
    setIsPrintingPrecuenta(true);
    try {
      let waiterName: string | null = null;
      if (order.waiterId) {
        const waiter = usersData.find((u) => u.id === order.waiterId);
        if (waiter) waiterName = waiter.name;
      }
      const result = await printPrecuenta(order, {
        tableName: table?.name ?? null,
        waiterName,
        bcvRate: bcvRate > 0 ? bcvRate : undefined,
      });
      if (result.success) {
        const viaMsg =
          result.via === 'queue' ? ' (enviada a cola de impresión)' : '';
        toast.success({ title: `Precuenta enviada${viaMsg}` });
      } else {
        toast.error({ title: 'Error de impresión', description: result.error });
      }
    } catch {
      toast.error({ title: 'Error al imprimir precuenta' });
    } finally {
      setIsPrintingPrecuenta(false);
    }
  };

  // Crear cuenta por cobrar (pago pendiente)
  const handlePendingPayment = async () => {
    if (!order || !selectedCustomer) return;

    // Socio resuelto via /members (Firestore) pero sin customer real en Mongo:
    // useCustomerByMember devuelve id:'' en ese caso. Hay que crear/seleccionar
    // un customer antes o la cuenta por cobrar no tiene a quien apuntar.
    if (!selectedCustomer.id || !selectedCustomer.name) {
      toast.error({
        title: 'Cliente sin registro',
        description:
          'Este socio no esta en la base de clientes. Buscalo o crealo en "Cliente" antes de dejar pendiente.',
      });
      setShowCustomerSearch(true);
      return;
    }

    setIsProcessing(true);
    try {
      // Crear cuenta por cobrar
      const receivableData: Omit<AccountReceivable, 'id'> = {
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        orderId: order.id,
        invoiceNumber: `INV-${orderId.slice(-8).toUpperCase()}`,
        amount: totalWithTip,
        paidAmount: 0,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 días
        status: InvoiceStatusEnum.PENDING,
        description: `Orden #${orderId.slice(-8).toUpperCase()}`,
        createdAt: new Date(),
      };

      await createAccountsReceivable.mutateAsync(receivableData);

      // Actualizar orden — marcar como CREDIT (cuenta por cobrar)
      // El cobro real se hace desde el modulo de cuentas por cobrar
      await updateOrder.mutateAsync({
        id: order.id,
        data: {
          paymentStatus: PaymentStatusEnum.PENDING,
          status: OrderStatusEnum.CREDIT,
          customerId: selectedCustomer.id,
          tipAmount: tipAmount > 0 ? tipAmount : undefined,
          updatedAt: new Date(),
        },
      });

      // Liberar mesa si la orden tiene una asociada
      if (order.tableId) {
        await updateTable.mutateAsync({
          id: order.tableId,
          data: {
            orderId: null,
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
          },
        });
      }

      // Crear factura automáticamente para pagos pendientes
      const invoicePending = await createInvoiceForOrder(
        order,
        PaymentStatusEnum.PENDING,
      );
      // Enviar precuenta por WhatsApp (no bloquea si falla)
      void notifyCustomerWhatsApp(invoicePending);

      // Guardar propina si hay (Fase 2)
      if (tipAmount > 0 && order.waiterId) {
        try {
          let waiterName = 'Desconocido';
          try {
            const waiter = usersData.find((u) => u.id === order.waiterId);
            if (waiter) waiterName = waiter.name;
          } catch {
            /* no bloquear */
          }
          await createTip.mutateAsync({
            orderId: order.id,
            waiterId: order.waiterId,
            waiterName,
            amount: tipAmount,
            createdAt: new Date(),
            userId: user?.id || 'unknown-user',
          });
        } catch (tipErr) {
          console.warn(
            '[handlePendingPayment] Error guardando propina:',
            tipErr,
          );
        }
      }

      // La impresion termica se hace automaticamente en la receipt page al cargar
      // React Query maneja la invalidación de cache automáticamente

      router.push(`/private/pos/receipt/${order.id}`);
    } catch (error) {
      console.error(
        '[handleCuentaPendiente] Error al crear pago pendiente:',
        error,
      );
      toast.error({
        title: 'Error del sistema',
        description:
          'Error al registrar el pago pendiente. Intente nuevamente.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Función para cancelar y volver a la página anterior
  const handleCancelPayment = () => {
    toast.info({ title: 'Volviendo...', description: 'Pago cancelado' });
    if (order?.tableId) {
      router.push(
        `${PRIVATE_ROUTES.POS_ORDER}?tableId=${order.tableId}&orderId=${order.id}`,
      );
    } else {
      router.push(`${PRIVATE_ROUTES.POS_ORDER}?orderId=${order?.id}`);
    }
  };

  // Función para cobrar directamente (marcar como pagado y volver al POS)
  const _handleDirectCharge = async () => {
    if (!order) return;

    setIsProcessing(true);
    try {
      // Marcar orden como pagada directamente
      await updateOrder.mutateAsync({
        id: order.id,
        data: {
          paymentStatus: PaymentStatusEnum.PAID,
          status: OrderStatusEnum.PAID,
          updatedAt: new Date(),
        },
      });

      // Si la orden tiene una mesa asociada, limpiar la asociación y restaurar status
      if (order.tableId) {
        await updateTable.mutateAsync({
          id: order.tableId,
          data: {
            orderId: null,
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
          },
        });
      }

      // Crear factura automáticamente
      const invoicePaid = await createInvoiceForOrder(
        order,
        PaymentStatusEnum.PAID,
      );
      // Enviar factura por WhatsApp al cliente (no bloquea si falla)
      void notifyCustomerWhatsApp(invoicePaid);

      toast.success({
        title: 'Volviendo al POS...',
        description: 'Orden cobrada exitosamente',
      });
      router.push('/private/pos');
    } catch {
      toast.error({
        title: 'Error del sistema',
        description: 'Error al cobrar la orden',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePayment = async () => {
    if (!order) return;

    const totalPaid = calculateTotalPaid();
    const isPendingPayment =
      selectedCustomer &&
      selectedPaymentMethods.includes(PaymentMethodEnum.PENDING);

    if (totalPaid <= 0 && !isPendingPayment) {
      toast.error({
        title: 'Monto requerido',
        description: 'Debe ingresar al menos un monto de pago',
      });
      return;
    }

    // Validar referencias de tarjeta (no pueden estar duplicadas)
    if (selectedPaymentMethods.includes(PaymentMethodEnum.CARD)) {
      const seenInForm = new Set<string>();
      for (const entry of cardPayments) {
        const ref = entry.reference?.trim();
        const amount = parseFloat(entry.amount) || 0;
        if (!ref || amount <= 0) continue;

        // Duplicado dentro del mismo formulario
        if (seenInForm.has(ref)) {
          toast.error({
            title: 'Referencia duplicada',
            description: `La referencia "${ref}" esta repetida en este pago. Cada tarjeta debe tener una referencia unica.`,
          });
          return;
        }
        seenInForm.add(ref);

        // Duplicado en otro pago del sistema
        try {
          const conflict = await isPaymentReferenceUsed(ref, order.id);
          if (conflict) {
            toast.error({
              title: '🚫 Referencia duplicada',
              description: `La referencia "${ref}" ya fue usada en otro pago (orden ${conflict.orderId?.slice(-8) || 'N/A'}, $${conflict.amount.toFixed(2)}).`,
              duration: 10000,
            });
            return;
          }
        } catch (err) {
          console.error(
            '[PAY] isPaymentReferenceUsed (card) failed for ref',
            ref,
            err,
          );
          toast.error({
            title: 'Error al validar referencias',
            description: `No se pudo verificar la referencia "${ref}". ${err instanceof Error ? err.message : 'Intente nuevamente.'}`,
          });
          return;
        }
      }
    }

    setIsProcessing(true);
    try {
      toast.info({
        title: 'Por favor espere',
        description: 'Procesando pago...',
      });

      console.log(
        '[PAY] Iniciando pago — orderId:',
        order.id,
        'tableId:',
        order.tableId,
        'total:',
        order.total,
        'bcvRate:',
        bcvRate,
      );
      console.log(
        '[PAY] Métodos seleccionados:',
        selectedPaymentMethods,
        'montos:',
        paymentAmounts,
      );
      console.log(
        '[PAY] isPaymentComplete:',
        isPaymentComplete(),
        'totalPaidBs:',
        calculateTotalPaidInBs(),
        'totalDueBs:',
        order.total * bcvRate,
      );

      // Crear pagos por cada método usado (excepto CARD que se maneja aparte)
      const paymentPromises = selectedPaymentMethods
        .filter((method) => {
          if (method === PaymentMethodEnum.CARD) return false; // Las tarjetas van aparte
          const amountStr = paymentAmounts[method];
          return amountStr && parseFloat(amountStr) > 0;
        })
        .map((method) => {
          const amountStr = paymentAmounts[method];
          const amount = parseFloat(amountStr || '0');
          const isBsMethod = method === PaymentMethodEnum.CASH_BS;
          const reference = paymentReferences[method];
          // Tomar proof del pendingPayment correspondiente (cobro mesonero)
          const sourcePending = order.pendingPayments?.find(
            (pp) => pp.method === method,
          );
          const proofImageUrl =
            sourcePending?.proofUrls?.[0] ?? order.paymentProofUrls?.[0];
          const paymentData: Omit<Payment, 'id'> = {
            orderId: order.id,
            amount: isBsMethod ? bsToUsd(amount, bcvRate) : amount,
            method: method,
            userId: user?.id || 'unknown-user',
            createdAt: new Date(),
            ...(isBsMethod && {
              bcvRate,
              expectedAmountBS: amount,
            }),
            ...(reference && { transactionId: reference, reference }),
            ...(proofImageUrl && { proofImageUrl }),
          };
          return createPayment.mutateAsync(paymentData);
        });

      // Crear pagos de tarjeta (Fase 3 — múltiples entradas)
      if (selectedPaymentMethods.includes(PaymentMethodEnum.CARD)) {
        for (const entry of cardPayments) {
          const amount = parseFloat(entry.amount) || 0;
          if (amount <= 0) continue;
          paymentPromises.push(
            createPayment.mutateAsync({
              orderId: order.id,
              amount: bsToUsd(amount, bcvRate),
              method: PaymentMethodEnum.CARD,
              userId: user?.id || 'unknown-user',
              createdAt: new Date(),
              bcvRate,
              expectedAmountBS: amount,
              ...(entry.reference && { transactionId: entry.reference }),
            }),
          );
        }
      }

      console.log(
        '[PAY] Creando',
        paymentPromises.length,
        'registro(s) de pago...',
      );
      await Promise.all(paymentPromises);
      console.log('[PAY] Pagos creados OK');

      // Guardar propina en Firestore (Fase 2)
      if (tipAmount > 0 && order.waiterId) {
        try {
          let waiterName = 'Desconocido';
          try {
            const waiter = usersData.find((u) => u.id === order.waiterId);
            if (waiter) waiterName = waiter.name;
          } catch {
            /* no bloquear */
          }
          await createTip.mutateAsync({
            orderId: order.id,
            waiterId: order.waiterId,
            waiterName,
            amount: tipAmount,
            createdAt: new Date(),
            userId: user?.id || 'unknown-user',
          });
          console.log('[PAY] Propina guardada OK');
        } catch (tipErr) {
          console.warn(
            '[PAY] Error guardando propina (no bloqueante):',
            tipErr,
          );
        }
      }

      // Considerar pagos previos + nuevos para determinar estado
      const allTimePaid = previousPaymentsTotal + calculateTotalPaid();
      const fullyCovered = isPaymentComplete(); // ya compara contra remainingToPay

      // Verificacion de seguridad: no marcar como PAID si el total pagado
      // en USD es claramente menor al total de la orden (tolerancia de $0.50)
      const orderTotal = order.total + tipAmount;
      const isReallyFullyPaid = allTimePaid >= orderTotal - 0.5;
      const newStatus =
        fullyCovered && isReallyFullyPaid
          ? PaymentStatusEnum.PAID
          : PaymentStatusEnum.PARTIAL;

      console.log(
        '[PAY] newStatus:',
        newStatus,
        '— allTimePaid:',
        allTimePaid.toFixed(2),
        '— orderTotal:',
        orderTotal.toFixed(2),
        '— fullyCovered:',
        fullyCovered,
        '— isReallyFullyPaid:',
        isReallyFullyPaid,
        '— actualizando orden...',
      );
      await updateOrder.mutateAsync({
        id: order.id,
        data: {
          paymentStatus: newStatus,
          status:
            newStatus === PaymentStatusEnum.PAID
              ? OrderStatusEnum.PAID
              : order.status,
          customerId: selectedCustomer?.id || order.customerId,
          tipAmount: tipAmount > 0 ? tipAmount : undefined,
          updatedAt: new Date(),
        },
      });
      console.log('[PAY] Orden actualizada OK');

      // Solo liberar mesa cuando el pago es completo
      if (newStatus === PaymentStatusEnum.PAID && order.tableId) {
        console.log('[PAY] Liberando mesa:', order.tableId);
        await updateTable.mutateAsync({
          id: order.tableId,
          data: {
            orderId: null,
            status: TableStatusEnum.ISAVAILABLE,
            isAvailable: true,
          },
        });
        console.log('[PAY] Mesa liberada OK');
      } else {
        console.log(
          '[PAY] No se libera mesa — newStatus:',
          newStatus,
          'tableId:',
          order.tableId,
        );
      }

      // Actualizar factura existente o crear nueva
      if (existingInvoice) {
        await updateInvoice.mutateAsync({
          id: existingInvoice.id,
          data: {
            status:
              newStatus === PaymentStatusEnum.PAID
                ? InvoiceStatusEnum.PAID
                : InvoiceStatusEnum.PARTIALLY_PAID,
            paidAt:
              newStatus === PaymentStatusEnum.PAID ? new Date() : undefined,
            updatedAt: new Date(),
          },
        });
      } else {
        const invoiceNew = await createInvoiceForOrder(order, newStatus);
        void notifyCustomerWhatsApp(invoiceNew);
      }

      // Aplicar pagos a las cuentas por cobrar seleccionadas
      if (selectedReceivables.size > 0 && totalPaid >= totalOrderAndTip) {
        const excessPayment = totalPaid - totalOrderAndTip;

        // Distribuir el exceso de pago entre las cuentas seleccionadas
        let remainingPayment = excessPayment;

        for (const receivableId of Array.from(selectedReceivables)) {
          const receivable = customerReceivables.find(
            (r) => r.id === receivableId,
          );
          if (!receivable || remainingPayment <= 0) continue;

          const pending = receivable.amount - receivable.paidAmount;
          const paymentToApply = Math.min(pending, remainingPayment);

          // Actualizar la cuenta por cobrar
          const newPaidAmount = receivable.paidAmount + paymentToApply;
          const newStatus =
            newPaidAmount >= receivable.amount
              ? InvoiceStatusEnum.PAID
              : InvoiceStatusEnum.PARTIALLY_PAID;

          await updateAccountsReceivable.mutateAsync({
            id: receivableId,
            data: {
              paidAmount: newPaidAmount,
              status: newStatus,
              updatedAt: new Date(),
            },
          });

          remainingPayment -= paymentToApply;

          console.log(
            `✅ Aplicado $${paymentToApply.toFixed(2)} a cuenta ${receivable.invoiceNumber}`,
          );
        }

        toast.success({
          title: 'Cuentas actualizadas',
          description: `Se aplicaron pagos a ${selectedReceivables.size} cuenta(s) por cobrar`,
        });
      }

      // Fire-and-forget: auto-print thermal receipt
      const printPayments: Payment[] = [
        // Pagos anteriores
        ...previousPayments,
        // Nuevos pagos (excepto tarjeta)
        ...selectedPaymentMethods
          .filter(
            (m) =>
              m !== PaymentMethodEnum.CARD &&
              paymentAmounts[m] &&
              parseFloat(paymentAmounts[m]) > 0,
          )
          .map((m) => ({
            id: '',
            orderId: order.id,
            amount:
              m === PaymentMethodEnum.CASH_BS
                ? bsToUsd(parseFloat(paymentAmounts[m] || '0'), bcvRate)
                : parseFloat(paymentAmounts[m] || '0'),
            method: m,
            userId: user?.id || '',
            createdAt: new Date(),
          })),
        // Pagos de tarjeta (múltiples)
        ...(selectedPaymentMethods.includes(PaymentMethodEnum.CARD)
          ? cardPayments
              .filter((e) => (parseFloat(e.amount) || 0) > 0)
              .map((e) => ({
                id: '',
                orderId: order.id,
                amount: bsToUsd(parseFloat(e.amount), bcvRate),
                method: PaymentMethodEnum.CARD as PaymentMethodEnum,
                userId: user?.id || '',
                createdAt: new Date(),
                ...(e.reference && { transactionId: e.reference }),
              }))
          : []),
      ];
      // La impresion termica se hace automaticamente en la receipt page al cargar

      // Actualizar creditUsed de forma no bloqueante para no retrasar la transición al recibo.
      if (appliedMemberCredit > 0 && memberCredit?.associateNumber) {
        const paddedAction = memberCredit.associateNumber.padStart(5, '0');
        void fetch(`/api/members/${paddedAction}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            creditUsed: memberCredit.creditUsed + appliedMemberCredit,
          }),
        }).catch((creditErr) => {
          console.warn('[handlePayment] Error actualizando creditUsed:', creditErr);
        });
      }

      // React Query maneja la invalidación de cache automáticamente

      toast.success({
        title: 'Redirigiendo al recibo...',
        description: '¡Pago procesado exitosamente!',
      });
      router.push(`/private/pos/receipt/${order.id}`);
    } catch (error) {
      console.error('[handlePayment] Error al procesar el pago:', error);
      toast.error({
        title: 'Error del sistema',
        description: 'Error al procesar el pago. Intente nuevamente.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTipSelect = (amount: number) => {
    // Limpiar tip custom al elegir preset
    setCustomTipBs('');
    setShowCustomTip(false);
    if (selectedTip === amount) {
      setSelectedTip(null);
      setTipAmount(0);
    } else {
      setSelectedTip(amount);
      setTipAmount(amount);
    }
  };

  const handleCustomTipBsChange = (value: string) => {
    // Solo numeros con maximo 2 decimales
    const cleaned = value.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const normalized =
      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
    setCustomTipBs(normalized);
    setSelectedTip(null);
    const bsNum = parseFloat(normalized) || 0;
    const usdTip = bcvRate > 0 ? bsToUsd(bsNum, bcvRate) : 0;
    setTipAmount(usdTip);
  };

  // === Helpers para múltiples tarjetas (Fase 3) ===
  const addCardPayment = () => {
    setCardPayments((prev) => [...prev, { amount: '', reference: '' }]);
  };

  const removeCardPayment = (index: number) => {
    setCardPayments((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) {
        // Si se eliminan todas, quitar CARD de seleccionados
        setSelectedPaymentMethods((methods) =>
          methods.filter((m) => m !== PaymentMethodEnum.CARD),
        );
        return [{ amount: '', reference: '' }];
      }
      return next;
    });
  };

  const updateCardPayment = (
    index: number,
    field: keyof CardPaymentEntry,
    value: string,
  ) => {
    setCardPayments((prev) =>
      prev.map((entry, i) =>
        i === index ? { ...entry, [field]: value } : entry,
      ),
    );
  };

  const getTotalCardAmount = (): number => {
    return cardPayments.reduce(
      (sum, entry) => sum + (parseFloat(entry.amount) || 0),
      0,
    );
  };

  const currentTime = new Date().toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (loading || !order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-page to-elevated">
        <div className="h-32 w-32 animate-spin rounded-full border-b-2 border-brand"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-page to-elevated p-4 overflow-x-hidden">
      <div className="mx-auto max-w-full">
        {/* Header Global - Súper Compacto */}
        <div className="mb-3 flex items-center justify-between px-2 py-2 bg-surface/80 rounded-lg backdrop-blur-sm border border-line">
          <div className="flex items-center gap-4">
            <h1 className="text-base font-bold text-content font-mono">
              {order
                ? getDisplayOrderNumber(order)
                : `#${orderId.slice(-8).toUpperCase()}`}
            </h1>
            <span className="text-xs text-dim">
              {table ? `${table.name} (Mesa ${table.number})` : 'LLEVAR'}
            </span>
            <span className="text-xs text-dim">{currentTime}</span>
            {previousPaymentsTotal > 0 && (
              <span className="text-xs px-2 py-0.5 bg-accent/15 text-accent rounded-full font-medium">
                Parcial — Pagado: ${previousPaymentsTotal.toFixed(2)}
              </span>
            )}
          </div>
        </div>

        {/* Layout Principal en 2 Columnas (7+5) */}
        <div className="grid grid-cols-12 gap-3 h-[calc(100vh-140px)] w-full max-w-none overflow-hidden">
          {/* Columna 1: Tabla de Items (7 columnas) */}
          <div className="col-span-7">
            <Card className="h-full overflow-hidden bg-surface/90 backdrop-blur-sm border-line">
              <div className="h-full flex flex-col">
                <div className="p-3 bg-elevated border-b border-line flex items-center justify-between">
                  <h2 className="font-semibold text-content">
                    PRODUCTOS
                    {splitMode && splitSubtotal !== null && (
                      <span className="ml-2 text-sm font-normal text-brand">
                        ({splitSelection.size} seleccionados · $
                        {splitSubtotal.toFixed(2)})
                      </span>
                    )}
                  </h2>
                  <button
                    onClick={toggleSplitMode}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      splitMode
                        ? 'bg-brand text-white shadow-sm'
                        : 'bg-surface text-dim border border-line hover:bg-elevated'
                    }`}
                  >
                    {splitMode ? 'Cuenta completa' : 'Dividir cuenta'}
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                  <Table
                    data={order.items}
                    columns={columns}
                    pageSize={20}
                    headerStyles="bg-elevated border-b border-line"
                    bodyStyles="bg-surface divide-y divide-line"
                    rowStyles="hover:bg-elevated transition-colors"
                  />
                </div>
              </div>
            </Card>
          </div>

          {/* Columna 2: Panel unificado (5 columnas) */}
          <div className="col-span-5 grid h-full overflow-hidden" style={{ gridTemplateRows: '1fr auto' }}>
            {/* Contenido scrolleable */}
            <div className="overflow-y-auto space-y-2 min-h-0 pr-1">
              {/* ── Totales compactos ── */}
              <Card className="p-3 bg-surface/95 backdrop-blur-sm border-line shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-semibold text-dim">
                    Total a Pagar
                  </h2>
                  {selectedCustomer && customerReceivables.length > 0 && (
                    <button
                      onClick={() => setShowReceivablesDetail(true)}
                      className="px-3 py-1 bg-accent/15 hover:bg-accent text-accent text-xs font-medium rounded-full transition-all flex items-center gap-1"
                    >
                      <AlertCircle className="h-3 w-3" />
                      {selectedReceivables.size > 0 ? (
                        <span>{selectedReceivables.size} cuenta(s)</span>
                      ) : (
                        <span>{customerReceivables.length} pendiente(s)</span>
                      )}
                    </button>
                  )}
                </div>

                {/* Total original cuando hay pagos previos */}
                {previousPaymentsTotal > 0 && order && (
                  <div className="bg-elevated rounded-xl p-2 mb-2 border border-line">
                    <div className="flex justify-between text-xs text-dim">
                      <span>Total factura:</span>
                      <span className="font-bold text-content">
                        ${order.total.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-ok">
                      <span>Pagado:</span>
                      <span className="font-bold">
                        ${previousPaymentsTotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-danger border-t border-line pt-1 mt-1">
                      <span>Pendiente:</span>
                      <span className="font-bold">
                        ${remainingToPay.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 mb-2">
                  {/* Total USD */}
                  <div className="bg-gradient-to-br from-brand/20 to-brand/10 border border-brand/30 rounded-xl p-2 shadow-md">
                    <div className="text-xl font-bold text-brand flex items-center justify-center gap-1">
                      <DollarSign className="h-4 w-4" />
                      {remainingToPay.toFixed(2)}
                    </div>
                    <div className="text-[10px] font-medium text-brand text-center">
                      {previousPaymentsTotal > 0 ? 'USD Restante' : 'USD'}
                    </div>
                  </div>
                  {/* Total Bs */}
                  <div className="bg-gradient-to-br from-ok/20 to-ok/10 border border-ok/30 rounded-xl p-2 shadow-md">
                    <div className="text-lg font-bold text-ok flex items-center justify-center gap-1">
                      <TrendingUp className="h-4 w-4" />
                      {remainingInBs.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-ok text-center flex items-center justify-center gap-1">
                      {loadingRate ? (
                        'Cargando...'
                      ) : (
                        <>
                          <span
                            className={isUsingDefaultRate ? 'text-accent' : ''}
                          >
                            BCV: {bcvRate.toFixed(2)}
                          </span>
                          <button
                            onClick={handleRefreshBcvRate}
                            disabled={loadingRate}
                            className="p-0.5 hover:bg-ok/30 rounded disabled:opacity-50 transition-colors"
                            title="Actualizar"
                          >
                            <TrendingUp
                              className={`w-3 h-3 ${loadingRate ? 'animate-spin' : ''}`}
                            />
                          </button>
                          {(isUsingDefaultRate || bcvRate <= 50) && (
                            <button
                              onClick={handleEditRateStart}
                              className="p-0.5 hover:bg-ok/30 rounded transition-colors"
                              title="Editar"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Propina inline */}
                <div className="mb-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-dim">
                      Propina:
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 5].map((tip) => (
                        <button
                          key={tip}
                          onClick={() => handleTipSelect(tip)}
                          className={`w-9 h-7 rounded-lg text-xs font-semibold transition-all ${
                            selectedTip === tip
                              ? 'bg-brand text-white shadow-sm scale-105'
                              : 'bg-elevated text-dim hover:bg-elevated'
                          }`}
                        >
                          ${tip}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomTip((v) => {
                            const next = !v;
                            if (!next) {
                              setCustomTipBs('');
                              setTipAmount(selectedTip ?? 0);
                            }
                            return next;
                          });
                        }}
                        className={`h-7 px-2 rounded-lg text-xs font-semibold transition-all ${
                          showCustomTip || customTipBs
                            ? 'bg-brand text-white shadow-sm scale-105'
                            : 'bg-elevated text-dim hover:bg-elevated'
                        }`}
                      >
                        Otro Bs
                      </button>
                    </div>
                  </div>
                  {showCustomTip && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <Input
                        type="text"
                        inputMode="decimal"
                        placeholder="Monto en Bs"
                        value={customTipBs}
                        onChange={(e) =>
                          handleCustomTipBsChange(e.target.value)
                        }
                        className="h-7 text-xs flex-1"
                        autoFocus
                      />
                      {customTipBs && bcvRate > 0 && (
                        <span className="text-[10px] text-dim whitespace-nowrap">
                          ≈ ${tipAmount.toFixed(2)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Desglose servicio */}
                {order && (order.serviceCharge || 0) > 0 && (
                  <div className="mb-1.5 p-1.5 bg-ok/15 rounded-lg border border-ok/20">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex justify-between text-dim">
                        <span>Subtotal:</span>
                        <span>${order.subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-ok font-semibold">
                        <span>Servicio (10%):</span>
                        <span>${(order.serviceCharge || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Desglose crédito socio */}
                {appliedMemberCredit > 0 && (
                  <div className="mb-1.5 p-1.5 bg-accent/15 rounded-lg border border-accent/20">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex justify-between text-dim">
                        <span>Total orden:</span>
                        <span>
                          ${(totalWithTip + appliedMemberCredit).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-accent font-semibold">
                        <span>
                          Crédito socio #{memberCredit?.associateNumber}:
                        </span>
                        <span>-${appliedMemberCredit.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Desglose cuentas seleccionadas */}
                {selectedReceivables.size > 0 && (
                  <div className="mb-1.5 p-1.5 bg-accent/15 rounded-lg border border-accent/20">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex justify-between text-dim">
                        <span>Orden:</span>
                        <span>${order?.total.toFixed(2)}</span>
                      </div>
                      {tipAmount > 0 && (
                        <div className="flex justify-between text-dim">
                          <span>Propina:</span>
                          <span>${tipAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-accent font-semibold">
                        <span>+{selectedReceivables.size} cuenta(s):</span>
                        <span>${selectedReceivablesTotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {/* ── Pagos Anteriores (solo si hay) ── */}
              {previousPayments.length > 0 && (
                <Card className="p-2 bg-surface/90 backdrop-blur-sm border-accent/20">
                  <button
                    onClick={() =>
                      setShowPreviousPayments(!showPreviousPayments)
                    }
                    className="w-full flex items-center justify-between text-xs font-semibold text-accent"
                  >
                    <span>Pagos Anteriores ({previousPayments.length})</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">
                        ${previousPaymentsTotal.toFixed(2)}
                      </span>
                      {showPreviousPayments ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </div>
                  </button>
                  {showPreviousPayments && (
                    <div className="mt-2 space-y-1 border-t border-accent/20 pt-2">
                      {previousPayments.map((pp, idx) => (
                        <div
                          key={pp.id || idx}
                          className="flex justify-between text-xs text-dim"
                        >
                          <span>
                            {pp.method === PaymentMethodEnum.CASH_BS
                              ? 'Efec. Bs'
                              : pp.method === PaymentMethodEnum.CASH_USD
                                ? 'Efec. $'
                                : pp.method === PaymentMethodEnum.CARD
                                  ? 'Tarjeta'
                                  : pp.method === PaymentMethodEnum.PAGO_MOVIL
                                    ? 'P. Móvil'
                                    : pp.method === PaymentMethodEnum.TRANSFER
                                      ? 'Transf.'
                                      : pp.method}
                          </span>
                          <span className="font-semibold">
                            ${pp.amount.toFixed(2)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between text-xs font-bold text-accent border-t border-accent/20 pt-1">
                        <span>Restante:</span>
                        <span>${remainingToPay.toFixed(2)}</span>
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* ── Info de pagos del mesonero (solo PENDING_VERIFICATION) ──
                  Muestra detalle cuando hay pendingPayments.
                  Si solo hay campos directos en order (APK vieja / DTO legacy)
                  usa esos como fallback. */}
              {order?.paymentStatus ===
                PaymentStatusEnum.PENDING_VERIFICATION &&
                (() => {
                  // Tasa efectiva: la que el mesonero uso al cobrar, o si no
                  // existe (DTO legacy stripeo el campo), la tasa actual del cajero.
                  const effectiveBcv = order.bcvRate ?? bcvRate;

                  const pendingList =
                    order.pendingPayments && order.pendingPayments.length > 0
                      ? order.pendingPayments
                      : order.paymentMethod
                        ? [
                            {
                              method: order.paymentMethod,
                              amount: order.total,
                              amountBs:
                                order.paymentAmountBs ??
                                (effectiveBcv > 0
                                  ? order.total * effectiveBcv
                                  : 0),
                              reference: order.paymentReference ?? null,
                              pagoMovilPhone: order.pagoMovilPhone ?? null,
                              pagoMovilCedula: order.pagoMovilCedula ?? null,
                              pagoMovilBanco: order.pagoMovilBanco ?? null,
                              proofUrls: order.paymentProofUrls ?? null,
                            },
                          ]
                        : [];

                  if (pendingList.length === 0) return null;

                  const methodLabel = (m: PaymentMethodEnum) =>
                    m === PaymentMethodEnum.CASH_BS
                      ? 'Efec. Bs'
                      : m === PaymentMethodEnum.CASH_USD
                        ? 'Efec. $'
                        : m === PaymentMethodEnum.PAGO_MOVIL
                          ? 'P. Móvil'
                          : m === PaymentMethodEnum.CARD
                            ? 'Tarjeta'
                            : m === PaymentMethodEnum.TRANSFER
                              ? 'Transf.'
                              : String(m);

                  return (
                    <Card className="p-3 bg-accent/15 backdrop-blur-sm border-accent/20">
                      <h3 className="mb-2 text-xs font-semibold text-accent flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Cobro registrado por el mesonero
                        {order.waiterName ? ` · ${order.waiterName}` : ''}
                      </h3>

                      <div className="space-y-2">
                        {pendingList.map((pp, idx) => {
                          const isPagoMovil =
                            pp.method === PaymentMethodEnum.PAGO_MOVIL;
                          const hasPagoMovilData =
                            isPagoMovil &&
                            (pp.pagoMovilPhone ||
                              pp.pagoMovilCedula ||
                              pp.pagoMovilBanco);
                          const proofs = pp.proofUrls ?? [];

                          // Resolver montos en ambas monedas con los datos que haya.
                          // pp.amount es USD; pp.amountBs es Bs. Si uno es 0 y hay
                          // tasa, derivarlo del otro.
                          const amountUsd =
                            pp.amount && pp.amount > 0
                              ? pp.amount
                              : effectiveBcv > 0
                                ? pp.amountBs / effectiveBcv
                                : 0;
                          const amountBs =
                            pp.amountBs && pp.amountBs > 0
                              ? pp.amountBs
                              : effectiveBcv > 0
                                ? (pp.amount ?? 0) * effectiveBcv
                                : 0;

                          return (
                            <div
                              key={idx}
                              className="p-2 bg-surface/60 rounded-lg border border-accent/20 space-y-1.5"
                            >
                              {/* Header: método + monto */}
                              <div className="flex items-center justify-between text-xs">
                                <span className="px-1.5 py-0.5 bg-accent/15 text-accent rounded font-medium">
                                  {methodLabel(pp.method)}
                                </span>
                                <div className="text-right">
                                  <div className="font-bold text-accent">
                                    ${amountUsd.toFixed(2)}
                                  </div>
                                  {amountBs > 0 ? (
                                    <div className="text-[10px] text-dim">
                                      Bs. {amountBs.toFixed(2)}
                                      {!order.bcvRate ? ' · tasa actual' : ''}
                                    </div>
                                  ) : null}
                                </div>
                              </div>

                              {/* Referencia */}
                              {pp.reference && (
                                <div className="flex justify-between text-[11px] text-dim">
                                  <span>Referencia:</span>
                                  <span className="font-mono text-white">
                                    {pp.reference}
                                  </span>
                                </div>
                              )}

                              {/* Datos Pago Móvil */}
                              {hasPagoMovilData && (
                                <div className="pt-1.5 border-t border-accent/10 space-y-0.5 text-[11px]">
                                  {pp.pagoMovilBanco && (
                                    <div className="flex justify-between">
                                      <span className="text-dim">Banco:</span>
                                      <span className="text-white">
                                        {pp.pagoMovilBanco}
                                      </span>
                                    </div>
                                  )}
                                  {pp.pagoMovilPhone && (
                                    <div className="flex justify-between">
                                      <span className="text-dim">
                                        Teléfono:
                                      </span>
                                      <span className="text-white font-mono">
                                        {pp.pagoMovilPhone}
                                      </span>
                                    </div>
                                  )}
                                  {pp.pagoMovilCedula && (
                                    <div className="flex justify-between">
                                      <span className="text-dim">Cédula:</span>
                                      <span className="text-white font-mono">
                                        {pp.pagoMovilCedula}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Comprobantes */}
                              {proofs.length > 0 && (
                                <div className="pt-1.5 border-t border-accent/10">
                                  <div className="text-[11px] text-dim mb-1">
                                    Comprobante{proofs.length > 1 ? 's' : ''}:
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {proofs.map((url, pIdx) => (
                                      <a
                                        key={pIdx}
                                        href={url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block w-16 h-16 rounded overflow-hidden border border-accent/30 hover:border-accent transition-colors"
                                        title="Ver comprobante"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={url}
                                          alt={`Comprobante ${pIdx + 1}`}
                                          className="w-full h-full object-cover"
                                        />
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {order.bcvRate && (
                        <p className="text-[10px] text-accent mt-2">
                          Tasa del mesonero: {order.bcvRate.toFixed(2)} Bs/$
                        </p>
                      )}
                    </Card>
                  );
                })()}

              {/* ── Métodos de Pago — Grid 3x2 de toggles ── */}
              <Card className="p-3 bg-surface/90 backdrop-blur-sm border-line">
                <h3 className="mb-2 text-xs font-semibold text-dim">
                  Métodos de Pago
                </h3>

                {/* Grid 3x2 de botones toggle */}
                <div className="grid grid-cols-3 gap-1.5 mb-3">
                  {[
                    {
                      method: PaymentMethodEnum.CASH_BS,
                      icon: Banknote,
                      label: 'Efec. Bs',
                    },
                    {
                      method: PaymentMethodEnum.CASH_USD,
                      icon: DollarSign,
                      label: 'Efec. $',
                    },
                    {
                      method: PaymentMethodEnum.PAGO_MOVIL,
                      icon: Smartphone,
                      label: 'P. Móvil',
                    },
                    {
                      method: PaymentMethodEnum.CARD,
                      icon: CreditCard,
                      label: 'Tarjeta',
                    },
                    {
                      method: PaymentMethodEnum.TRANSFER,
                      icon: Calculator,
                      label: 'Transf.',
                    },
                  ].map(({ method, icon: Icon, label }) => (
                    <button
                      key={method}
                      onClick={() => handlePaymentMethodToggle(method)}
                      className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-semibold transition-all ${
                        selectedPaymentMethods.includes(method)
                          ? 'bg-brand text-white shadow-sm'
                          : 'bg-elevated text-dim hover:bg-elevated'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Inputs expandidos para métodos seleccionados */}
                <div className="space-y-2">
                  {/* Efectivo BS */}
                  {selectedPaymentMethods.includes(
                    PaymentMethodEnum.CASH_BS,
                  ) && (
                    <div className="p-2 bg-elevated rounded-lg border border-line">
                      <label className="text-[10px] font-medium text-dim mb-1 block">
                        Efectivo Bs
                      </label>
                      <Input
                        type="number"
                        placeholder="Monto Bs"
                        value={paymentAmounts[PaymentMethodEnum.CASH_BS]}
                        onChange={(e) =>
                          handleAmountChange(
                            PaymentMethodEnum.CASH_BS,
                            e.target.value,
                          )
                        }
                        className="w-full h-8 text-xs border-line focus:border-brand"
                      />
                    </div>
                  )}

                  {/* Efectivo USD */}
                  {selectedPaymentMethods.includes(
                    PaymentMethodEnum.CASH_USD,
                  ) && (
                    <div className="p-2 bg-elevated rounded-lg border border-line">
                      <label className="text-[10px] font-medium text-dim mb-1 block">
                        Efectivo USD
                      </label>
                      <Input
                        type="number"
                        placeholder="Monto USD"
                        value={paymentAmounts[PaymentMethodEnum.CASH_USD]}
                        onChange={(e) =>
                          handleAmountChange(
                            PaymentMethodEnum.CASH_USD,
                            e.target.value,
                          )
                        }
                        className="w-full h-8 text-xs border-line focus:border-brand"
                      />
                    </div>
                  )}

                  {/* Pago Móvil */}
                  {selectedPaymentMethods.includes(
                    PaymentMethodEnum.PAGO_MOVIL,
                  ) && (
                    <div className="p-2 bg-elevated rounded-lg border border-line">
                      <label className="text-[10px] font-medium text-dim mb-1 block">
                        Pago Móvil
                      </label>
                      <div className="flex gap-1">
                        <Input
                          type="text"
                          readOnly
                          placeholder={
                            verifiedPagoMoviles.length > 0
                              ? `${verifiedPagoMoviles.length} pago(s)`
                              : 'Agregar'
                          }
                          value={
                            verifiedPagoMoviles.length > 0
                              ? `${verifiedPagoMoviles.length} verificado(s)`
                              : ''
                          }
                          className="flex-1 h-8 text-xs border-line bg-surface cursor-pointer"
                          onClick={() => setShowPagoMovilModal(true)}
                        />
                        <button
                          onClick={() => setShowPagoMovilModal(true)}
                          className="px-2 bg-brand hover:bg-brand text-white rounded-lg text-xs font-bold"
                          title="Agregar"
                        >
                          +
                        </button>
                      </div>
                      {/* Historial PM inline compacto */}
                      {verifiedPagoMoviles.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {verifiedPagoMoviles.map((pm, idx) => {
                            const isOk = pm.status === 'verified';
                            return (
                              <div
                                key={pm.id || idx}
                                className={`flex items-center justify-between text-xs p-1.5 rounded ${isOk ? 'bg-ok/15 text-ok' : 'bg-accent/10 text-accent'}`}
                              >
                                <span className="font-medium">
                                  Ref: {pm.referenceNumber}
                                </span>
                                <span className="font-semibold">
                                  Bs.{pm.expectedAmountBS?.toFixed(2) || 'N/A'}{' '}
                                  → $
                                  {pm.expectedAmountUSD?.toFixed(2) ||
                                    pm.expectedAmount?.toFixed(2) ||
                                    '?'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tarjeta — Lista dinámica (Fase 3) */}
                  {selectedPaymentMethods.includes(PaymentMethodEnum.CARD) && (
                    <div className="p-2 bg-elevated rounded-lg border border-line space-y-2">
                      <label className="text-[10px] font-medium text-dim block">
                        Tarjeta(s) Bs
                      </label>
                      {cardPayments.map((entry, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            placeholder="Monto Bs"
                            value={entry.amount}
                            onChange={(e) =>
                              updateCardPayment(idx, 'amount', e.target.value)
                            }
                            className="flex-1 h-8 text-xs border-line focus:border-brand"
                          />
                          <Input
                            type="text"
                            placeholder="Ref."
                            value={entry.reference}
                            onChange={(e) =>
                              updateCardPayment(
                                idx,
                                'reference',
                                e.target.value,
                              )
                            }
                            className="w-24 h-8 text-xs border-line focus:border-brand"
                          />
                          {cardPayments.length > 1 && (
                            <button
                              onClick={() => removeCardPayment(idx)}
                              className="p-1 text-danger hover:text-danger hover:bg-danger/10 rounded transition-colors"
                              title="Eliminar tarjeta"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        onClick={addCardPayment}
                        className="w-full flex items-center justify-center gap-1 py-1.5 border-2 border-dashed border-line text-brand hover:border-brand hover:text-dim rounded-lg text-xs font-medium transition-colors"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Agregar otra tarjeta</span>
                      </button>
                    </div>
                  )}

                  {/* Transferencia */}
                  {selectedPaymentMethods.includes(
                    PaymentMethodEnum.TRANSFER,
                  ) && (
                    <div className="p-2 bg-elevated rounded-lg border border-line">
                      <label className="text-[10px] font-medium text-dim mb-1 block">
                        Transferencia USD
                      </label>
                      <Input
                        type="number"
                        placeholder="Monto USD"
                        value={paymentAmounts[PaymentMethodEnum.TRANSFER]}
                        onChange={(e) =>
                          handleAmountChange(
                            PaymentMethodEnum.TRANSFER,
                            e.target.value,
                          )
                        }
                        className="w-full h-8 text-xs border-line focus:border-brand"
                      />
                    </div>
                  )}
                </div>
              </Card>

              {/* ── Cliente (colapsable) ── */}
              <Card className="p-2 bg-surface/90 backdrop-blur-sm border-line">
                <button
                  onClick={() => setShowCustomerSearch(!showCustomerSearch)}
                  className="w-full flex items-center justify-between"
                >
                  <h3 className="text-xs font-semibold text-dim">
                    Cliente{' '}
                    {selectedCustomer
                      ? `— ${selectedCustomer.name}`
                      : '(opcional)'}
                  </h3>
                  {showCustomerSearch ? (
                    <ChevronUp className="h-3.5 w-3.5 text-dim" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-dim" />
                  )}
                </button>
                {showCustomerSearch && (
                  <div className="mt-2">
                    <CustomerSearch
                      onSelectCustomerAction={setSelectedCustomer}
                      selectedCustomer={selectedCustomer}
                    />
                  </div>
                )}
              </Card>

              {/* ── Crédito Socio ── */}
              {(memberCredit ||
                (order?.associateNumber && isLoadingCredit)) && (
                <Card className="p-3 bg-surface/90 backdrop-blur-sm border-accent">
                  <div className="flex items-center gap-2 mb-2">
                    <Award className="h-4 w-4 text-accent" />
                    <h3 className="text-xs font-semibold text-accent">
                      Crédito Socio #{order?.associateNumber}
                    </h3>
                  </div>

                  {isLoadingCredit && (
                    <p className="text-xs text-dim">Cargando crédito...</p>
                  )}

                  {memberCredit && !isLoadingCredit && (
                    <>
                      <div className="text-xs text-dim mb-2">
                        {memberCredit.nombre} · {memberCredit.creditMonthsPaid}{' '}
                        mes(es) al día
                      </div>

                      <div className="grid grid-cols-2 gap-2 mb-2 text-xs">
                        <div className="bg-accent/10 rounded-lg p-2 text-center border border-accent/20">
                          <div className="font-bold text-accent">
                            ${memberCredit.creditLimit.toFixed(2)}
                          </div>
                          <div className="text-accent">Límite</div>
                        </div>
                        <div className="bg-ok/15 rounded-lg p-2 text-center border border-ok/20">
                          <div className="font-bold text-ok">
                            ${memberCredit.creditAvailable.toFixed(2)}
                          </div>
                          <div className="text-ok">Disponible</div>
                        </div>
                      </div>

                      {eligibleCreditAmount > 0 &&
                        appliedMemberCredit === 0 && (
                          <div className="mb-2 p-2 bg-elevated rounded-lg border border-brand/20 text-xs text-brand">
                            Monto elegible (sin alcohol):{' '}
                            <span className="font-bold">
                              ${eligibleCreditAmount.toFixed(2)}
                            </span>
                          </div>
                        )}

                      {appliedMemberCredit > 0 && (
                        <div className="mb-2 p-2 bg-ok/15 rounded-lg border border-ok/20 text-xs text-ok flex items-center justify-between">
                          <span>Crédito aplicado:</span>
                          <span className="font-bold">
                            -${appliedMemberCredit.toFixed(2)}
                          </span>
                        </div>
                      )}

                      {memberCredit.creditAvailable <= 0 ? (
                        <p className="text-xs text-danger text-center">
                          Sin crédito disponible
                        </p>
                      ) : eligibleCreditAmount <= 0 ? (
                        <p className="text-xs text-dim text-center">
                          No hay ítems elegibles (solo aplica a comidas y
                          bebidas no alcohólicas)
                        </p>
                      ) : appliedMemberCredit === 0 ? (
                        <button
                          onClick={() =>
                            setAppliedMemberCredit(eligibleCreditAmount)
                          }
                          className="w-full py-1.5 bg-accent/100 hover:bg-accent text-white rounded-lg text-xs font-semibold transition-all"
                        >
                          Aplicar ${eligibleCreditAmount.toFixed(2)} de crédito
                        </button>
                      ) : (
                        <button
                          onClick={() => setAppliedMemberCredit(0)}
                          className="w-full py-1.5 bg-elevated hover:bg-elevated text-dim rounded-lg text-xs font-medium transition-all"
                        >
                          Quitar crédito aplicado
                        </button>
                      )}
                    </>
                  )}
                </Card>
              )}

              {/* ── Resumen de pago ── */}
              {calculateTotalPaid() > 0 && (
                <Card className="p-2 bg-surface/90 backdrop-blur-sm border-line">
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-medium text-dim">
                        Pagado (esta sesión):
                      </span>
                      <span className="font-bold text-sm text-brand">
                        ${calculateTotalPaid().toFixed(2)}
                      </span>
                    </div>
                    {previousPaymentsTotal > 0 && (
                      <div className="flex justify-between items-center text-xs text-dim">
                        <span>+ Pagos anteriores:</span>
                        <span>${previousPaymentsTotal.toFixed(2)}</span>
                      </div>
                    )}
                    {(() => {
                      const changeBs =
                        bcvRate > 0
                          ? calculateTotalPaidInBs() - remainingToPay * bcvRate
                          : (calculateTotalPaid() - remainingToPay) *
                            (bcvRate || 1);
                      if (changeBs <= 0.01) return null;
                      const changeUsd =
                        bcvRate > 0 ? changeBs / bcvRate : changeBs;
                      return (
                        <div className="border-t pt-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-dim">Cambio $:</span>
                            <span className="font-semibold text-ok">
                              ${changeUsd.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-dim">Cambio Bs:</span>
                            <span className="font-semibold text-ok">
                              Bs. {changeBs.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                    {!isPaymentComplete() && calculateTotalPaid() > 0 && (
                      <div className="border-t pt-1">
                        <div className="flex justify-between text-accent">
                          <span className="text-xs font-medium">
                            Falta USD:
                          </span>
                          <span className="font-bold text-xs">
                            $
                            {(remainingToPay - calculateTotalPaid()).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-accent">
                          <span className="text-xs font-medium">Falta Bs:</span>
                          <span className="font-bold text-xs">
                            Bs.{' '}
                            {(() => {
                              const diff =
                                remainingInBs - calculateTotalPaidInBs();
                              return diff > 2 ? diff.toFixed(2) : '0.00';
                            })()}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </div>

            {/* ── Botones de Acción - Sticky bottom ── */}
            <div className="sticky bottom-0 z-10 space-y-1.5 pt-2 pb-3 border-t border-line bg-surface/95 backdrop-blur-sm">
              <div className="text-center leading-none">
                <div className="text-xs text-dim">
                  {calculateTotalPaid() <= 0
                    ? 'Selecciona método de pago'
                    : isPaymentComplete()
                      ? (() => {
                          const chBs =
                            bcvRate > 0
                              ? calculateTotalPaidInBs() -
                                remainingToPay * bcvRate
                              : 0;
                          return chBs > 0.01
                            ? `Pago completo — Cambio: $${bsToUsd(chBs, bcvRate).toFixed(2)}`
                            : 'Pago completo';
                        })()
                      : (() => {
                          const diff = Math.max(
                            0,
                            remainingInBs - calculateTotalPaidInBs(),
                          );
                          return diff > 2
                            ? `Falta: Bs.${diff.toFixed(2)}`
                            : 'Pago completo';
                        })()}
                </div>
              </div>

              <div
                className={`grid gap-2 ${selectedCustomer ? 'grid-cols-3' : 'grid-cols-2'}`}
              >
                <Button
                  onClick={handleCancelPayment}
                  variant="outline"
                  className="h-10 px-3 bg-surface border-2 border-dim/40 text-content hover:bg-elevated hover:border-dim/60 flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Volver</span>
                </Button>
                <Button
                  onClick={() => void handlePrintPrecuenta()}
                  disabled={isPrintingPrecuenta}
                  variant="outline"
                  className="h-10 px-3 bg-brand/5 border-2 border-brand text-brand hover:bg-brand/10 flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{isPrintingPrecuenta ? '...' : 'Precuenta'}</span>
                </Button>
                {selectedCustomer ? (
                  <Button
                    onClick={handlePendingPayment}
                    disabled={isProcessing}
                    className="h-10 px-3 bg-accent hover:bg-accent/90 text-white border-2 border-accent flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg shadow-sm"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Dejar Pend.</span>
                  </Button>
                ) : null}
              </div>

              {!isPaymentComplete() && calculateTotalPaid() > 0 ? (
                <Button
                  onClick={handlePayment}
                  disabled={isProcessing}
                  className="w-full h-12 px-4 bg-accent hover:bg-accent/90 text-white shadow-md border-2 border-accent disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm font-bold rounded-lg"
                >
                  {isProcessing ? (
                    <span>Procesando...</span>
                  ) : (
                    <>
                      <Clock className="w-4 h-4" />
                      <span>
                        Pago Parcial — Falta Bs.
                        {Math.max(
                          0,
                          remainingInBs - calculateTotalPaidInBs(),
                        ).toFixed(2)}
                      </span>
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  onClick={handlePayment}
                  disabled={isProcessing || calculateTotalPaid() <= 0}
                  className="w-full h-12 px-4 bg-ok hover:bg-ok/90 text-white shadow-md border-2 border-ok disabled:bg-ok/90 disabled:text-white disabled:border-ok disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm font-bold rounded-lg"
                >
                  {isProcessing ? (
                    <span>Procesando...</span>
                  ) : calculateTotalPaid() <= 0 ? (
                    <>
                      <XCircle className="w-4 h-4" />
                      <span>Ingrese un monto</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>Procesar Pago</span>
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal de confirmación de eliminación */}
      <Modal isOpen={showDeleteConfirm} onClose={cancelDeleteItem}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-shrink-0 w-10 h-10 bg-danger/10 rounded-full flex items-center justify-center">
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

      {/* Modal de Pago Móvil */}
      <Modal
        isOpen={showPagoMovilModal}
        onClose={handlePagoMovilCancel}
        className="max-w-md"
      >
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold text-content flex items-center gap-2">
              <Smartphone className="h-6 w-6 text-brand" />
              Pago Móvil
            </h3>
            <button
              onClick={handlePagoMovilCancel}
              className="text-dim hover:text-dim transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Toggle Manual / Automático */}
          <div className="flex bg-elevated rounded-lg p-1 mb-4">
            <button
              onClick={() => setPagoMovilMode('manual')}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${
                pagoMovilMode === 'manual'
                  ? 'bg-surface text-dim shadow-sm'
                  : 'text-dim hover:text-dim'
              }`}
            >
              Manual
            </button>
            <button
              onClick={() => setPagoMovilMode('auto')}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition-all ${
                pagoMovilMode === 'auto'
                  ? 'bg-surface text-dim shadow-sm'
                  : 'text-dim hover:text-dim'
              }`}
            >
              Verificación BDV
            </button>
          </div>

          <div className="space-y-4">
            {/* Monto - siempre visible */}
            <div>
              <label className="block text-sm font-medium text-dim mb-2">
                Monto (Bs)
              </label>
              <Input
                type="number"
                placeholder="0.00"
                value={pagoMovilData.amount}
                onChange={(e) =>
                  setPagoMovilData((prev) => ({
                    ...prev,
                    amount: e.target.value,
                  }))
                }
                onBlur={(e) => {
                  const value = parseFloat(e.target.value);
                  if (!isNaN(value) && value > 0) {
                    setPagoMovilData((prev) => ({
                      ...prev,
                      amount: value.toFixed(2),
                    }));
                  }
                }}
                className="w-full h-12 text-lg border-line focus:border-brand focus:ring-brand/30"
                step="0.01"
                min="0"
              />
              <div className="text-xs text-dim mt-1">
                Equivalente: $
                {bcvRate > 0
                  ? bsToUsd(
                      parseFloat(pagoMovilData.amount || '0'),
                      bcvRate,
                    ).toFixed(2)
                  : '0.00'}{' '}
                USD
              </div>
            </div>

            {/* Referencia - siempre visible */}
            <div>
              <label className="block text-sm font-medium text-dim mb-2">
                Número de Referencia
              </label>
              <Input
                type="text"
                placeholder="123456789"
                value={pagoMovilData.reference}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '');
                  setPagoMovilData((prev) => ({ ...prev, reference: value }));
                }}
                className="w-full h-12 text-lg border-line focus:border-brand focus:ring-brand/30"
              />
            </div>

            {/* Campos adicionales solo en modo automático */}
            {pagoMovilMode === 'auto' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-dim mb-2">
                    Fecha del Pago
                  </label>
                  <Input
                    type="date"
                    value={pagoMovilData.fechaPago}
                    max={new Date().toISOString().split('T')[0]}
                    onChange={(e) =>
                      setPagoMovilData((prev) => ({
                        ...prev,
                        fechaPago: e.target.value,
                      }))
                    }
                    className="w-full h-12 text-lg border-line focus:border-brand focus:ring-brand/30"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-dim mb-2">
                    Cédula del Pagador
                  </label>
                  <Input
                    type="text"
                    placeholder="V12345678"
                    value={pagoMovilData.cedula}
                    onChange={(e) => {
                      const value = e.target.value.toUpperCase();
                      setPagoMovilData((prev) => ({ ...prev, cedula: value }));
                    }}
                    className="w-full h-12 text-lg border-line focus:border-brand focus:ring-brand/30"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-dim mb-2">
                    Banco Origen
                  </label>
                  <select
                    value={pagoMovilData.banco}
                    onChange={(e) =>
                      setPagoMovilData((prev) => ({
                        ...prev,
                        banco: e.target.value,
                      }))
                    }
                    className="w-full h-12 text-base border border-line focus:border-brand focus:ring-brand/30 rounded-md px-3 bg-surface text-content"
                  >
                    <option value="">Seleccionar banco...</option>
                    {VENEZUELAN_BANKS.map((bank) => (
                      <option key={bank.code} value={bank.code}>
                        {bank.code} - {bank.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-dim mb-2">
                    Número de Teléfono
                  </label>
                  <Input
                    type="tel"
                    placeholder="04123456789"
                    value={pagoMovilData.phone}
                    onChange={(e) => {
                      const value = e.target.value
                        .replace(/\D/g, '')
                        .slice(0, 11);
                      setPagoMovilData((prev) => ({ ...prev, phone: value }));
                    }}
                    className="w-full h-12 text-lg border-line focus:border-brand focus:ring-brand/30"
                    maxLength={11}
                  />
                </div>
              </>
            )}
          </div>

          {/* Botones */}
          <div className="flex gap-3 mt-8">
            <Button
              onClick={handlePagoMovilCancel}
              variant="outline"
              className="flex-1 h-12 border-line text-dim hover:bg-elevated"
            >
              Cancelar
            </Button>
            <Button
              onClick={
                pagoMovilMode === 'manual'
                  ? handlePagoMovilManualSubmit
                  : handlePagoMovilSubmit
              }
              className="flex-1 h-12 bg-brand hover:bg-brand text-white"
              disabled={
                !pagoMovilData.amount ||
                parseFloat(pagoMovilData.amount) <= 0 ||
                pagoMovilData.reference.trim().length === 0 ||
                (pagoMovilMode === 'auto' &&
                  (pagoMovilData.phone.length < 10 ||
                    pagoMovilData.cedula.trim().length < 4 ||
                    !pagoMovilData.banco ||
                    !pagoMovilData.fechaPago))
              }
            >
              {pagoMovilMode === 'manual' ? 'Registrar' : 'Verificar'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal de Cuentas por Cobrar - Estilo Apple */}
      <Modal
        isOpen={showReceivablesDetail}
        onClose={() => setShowReceivablesDetail(false)}
      >
        <div className="p-6 max-w-3xl">
          {/* Título del Modal */}
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-content">
              Cuentas por Cobrar
            </h2>
            <button
              onClick={() => setShowReceivablesDetail(false)}
              className="p-2 hover:bg-elevated rounded-full transition-colors"
            >
              <X className="h-5 w-5 text-dim" />
            </button>
          </div>
          {/* Header con resumen */}
          <div className="mb-4 p-4 bg-gradient-to-br from-accent/10 to-accent/5 rounded-xl border border-accent/20">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-content">
                  {selectedCustomer?.name || 'Cliente'}
                </h3>
                <p className="text-xs text-dim mt-0.5">
                  {customerReceivables.length} cuenta(s) pendiente(s)
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs text-dim">Total pendiente</div>
                <div className="text-xl font-bold text-accent">
                  $
                  {customerReceivables
                    .reduce((sum, r) => sum + (r.amount - r.paidAmount), 0)
                    .toFixed(2)}
                </div>
              </div>
            </div>
            {selectedReceivables.size > 0 && (
              <div className="pt-3 mt-3 border-t border-accent flex items-center justify-between">
                <span className="text-sm font-medium text-dim">
                  Seleccionadas: {selectedReceivables.size}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold text-brand">
                    ${selectedReceivablesTotal.toFixed(2)}
                  </span>
                  <button
                    onClick={() => setSelectedReceivables(new Set())}
                    className="px-2 py-1 text-xs bg-elevated hover:bg-elevated rounded-md transition-colors"
                  >
                    Limpiar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Lista de cuentas scrolleable */}
          <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
            {customerReceivables.map((receivable) => {
              const pending = receivable.amount - receivable.paidAmount;
              const isSelected = selectedReceivables.has(receivable.id);

              return (
                <div
                  key={receivable.id}
                  onClick={() => toggleReceivableSelection(receivable.id)}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                    isSelected
                      ? 'bg-gradient-to-br from-page to-elevated border-brand shadow-md scale-[1.02]'
                      : 'bg-surface border-line hover:border-line hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1">
                      <div className="pt-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="w-5 h-5 text-brand rounded focus:ring-brand/30 cursor-pointer"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-sm font-bold text-content">
                            {receivable.invoiceNumber}
                          </span>
                          <span
                            className={`text-xs px-2 py-1 rounded-full font-medium ${
                              receivable.status === InvoiceStatusEnum.PENDING
                                ? 'bg-accent/15 text-accent'
                                : receivable.status ===
                                    InvoiceStatusEnum.PARTIALLY_PAID
                                  ? 'bg-brand/15 text-brand'
                                  : 'bg-ok/15 text-ok'
                            }`}
                          >
                            {receivable.status === InvoiceStatusEnum.PENDING
                              ? 'Pendiente'
                              : receivable.status ===
                                  InvoiceStatusEnum.PARTIALLY_PAID
                                ? 'Parcial'
                                : 'Pagada'}
                          </span>
                        </div>
                        {receivable.description && (
                          <div className="text-sm text-dim mb-2">
                            {receivable.description}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-sm">
                          <span className="text-dim">
                            Total:{' '}
                            <span className="font-semibold">
                              ${receivable.amount.toFixed(2)}
                            </span>
                          </span>
                          {receivable.paidAmount > 0 && (
                            <span className="text-ok">
                              Pagado:{' '}
                              <span className="font-semibold">
                                ${receivable.paidAmount.toFixed(2)}
                              </span>
                            </span>
                          )}
                          <span className="text-dim text-xs">
                            Vence:{' '}
                            {new Date(receivable.dueDate).toLocaleDateString(
                              'es-VE',
                              {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              },
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-dim mb-1">Pendiente</div>
                      <div className="text-xl font-bold text-accent">
                        ${pending.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer con acciones */}
          <div className="mt-4 pt-4 border-t border-line flex items-center justify-between gap-3">
            <Button
              onClick={() => setShowReceivablesDetail(false)}
              className="flex-1 bg-elevated hover:bg-elevated text-dim"
            >
              Cerrar
            </Button>
            {selectedReceivables.size > 0 && (
              <div className="text-right">
                <div className="text-xs text-dim">Se agregará al total</div>
                <div className="text-lg font-bold text-brand">
                  +${selectedReceivablesTotal.toFixed(2)}
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Toast Container para mostrar notificaciones - se renderiza automáticamente */}
    </div>
  );
}
