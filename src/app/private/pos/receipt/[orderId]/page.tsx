// app/pos/receipt/[orderId]/page.tsx
'use client';
import { use, useCallback, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Payment } from '@/modelTypes/payment';
import { useOrder } from '@/hooks/useOrders';
import { useUpdateTable } from '@/hooks/useTables';
import { useInvoices } from '@/hooks/useInvoices';
import { usePayments } from '@/hooks/usePayments';
import { useTips } from '@/hooks/useTips';
import { useUsers } from '@/hooks/useUsers';
import { TableStatusEnum, PaymentStatusEnum } from '@/shared';
import { Order } from '@/modelTypes/order';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/shared/button/Button';
import Receipt from '@/features/pos/Receipt';
import { convertFirebaseDate } from '@/shared/utils/dateHelpers';
import { PRIVATE_ROUTES } from '@/shared';
import {
  checkPrintService,
  printThermalReceipt,
} from '@/features/pos/services/thermalPrintService';

interface PageProps {
  params: Promise<{ orderId: string }>;
}

export default function ReceiptPage({ params }: PageProps) {
  const { orderId } = use(params);
  const router = useRouter();
  const { data: orderData, isLoading: orderLoading } = useOrder(orderId);
  const updateTable = useUpdateTable();
  const { data: paymentsData = [] } = usePayments();
  const { data: invoicesData = [] } = useInvoices();
  const { data: tipsData = [] } = useTips();
  const { data: usersData = [] } = useUsers();
  const [orderState, setOrderState] = useState<Order | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [waiterName, setWaiterName] = useState<string | undefined>(undefined);
  const [tipAmount, setTipAmount] = useState(0);
  const [printerOnline, setPrinterOnline] = useState<boolean | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [customerName, setCustomerName] = useState<string | undefined>(undefined);
  const [customerRif, setCustomerRif] = useState<string | undefined>(undefined);

  // Guard para detectar si hemos cargado satisfactoriamente al menos una vez la orden.
  // Evita abortar la navegacion del usuario si el cache la ordena limpiar despues del render.
  const hasLoadedOrderRef = useRef(false);
  // Fire-once guard para liberar mesa. Sin este ref, incluir updateTable en las deps
  // del useEffect crea un loop: mutateAsync → re-render → nueva ref de updateTable → re-run.
  const hasReleasedTableRef = useRef(false);

  // 1) Guard de presencia: si la orden no existe, volvemos al POS.
  useEffect(() => {
    if (orderData) {
      hasLoadedOrderRef.current = true;
    }
    if (!orderData && !orderLoading) {
      // Si ya la habiamos cargado y estamos intentando salir, no redirigir para evitar
      // pisotear la transicion del router Next.js hacia el sidebar.
      if (hasLoadedOrderRef.current) return;
      router.push(PRIVATE_ROUTES.POS);
    }
  }, [orderData, orderLoading, router]);

  // 2) Sincronizar estado base de la orden para el render del recibo.
  useEffect(() => {
    if (!orderData) return;
    setOrderState(orderData);
  }, [orderData]);

  // 3) Fallback idempotente para liberar mesa cuando la orden ya está pagada.
  // updateTable omitido de deps intencionalmente: incluirlo causa loop porque
  // useMutation retorna un nuevo objeto en cada render tras llamar mutateAsync.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!orderData || hasReleasedTableRef.current) return;
    if (orderData.paymentStatus !== PaymentStatusEnum.PAID || !orderData.tableId) return;

    hasReleasedTableRef.current = true;
    updateTable
      .mutateAsync({
        id: orderData.tableId,
        data: {
          orderId: null,
          status: TableStatusEnum.ISAVAILABLE,
          isAvailable: true,
        },
      })
      .catch((error) => {
        console.error('[ReceiptPage] Error al liberar mesa en fallback:', error);
        hasReleasedTableRef.current = false; // permite reintentar si falla
      });
  }, [orderData?.id, orderData?.paymentStatus, orderData?.tableId]);

  // 4) Datos derivados auxiliares (pagos, factura, propina, mesonero).
  useEffect(() => {
    const orderPayments = paymentsData.filter((p: Payment) => p.orderId === orderId);
    setPayments(orderPayments);
  }, [orderId, paymentsData]);

  useEffect(() => {
    const waiter = usersData.find((u) => u.id === orderData?.waiterId);
    setWaiterName(waiter?.name);
  }, [orderData?.waiterId, usersData]);

  useEffect(() => {
    const orderInvoice = invoicesData.find((inv) => inv.orderId === orderId);
    setCustomerName(orderInvoice?.customerName || undefined);
    setCustomerRif(orderInvoice?.customerRif || undefined);
  }, [orderId, invoicesData]);

  useEffect(() => {
    if (orderData?.tipAmount) {
      setTipAmount(orderData.tipAmount);
      return;
    }
    const orderTip = tipsData.find((t) => t.orderId === orderId);
    setTipAmount(orderTip?.amount || 0);
  }, [orderId, orderData?.tipAmount, tipsData]);

  // Check print service status
  useEffect(() => {
    checkPrintService().then(setPrinterOnline);
  }, []);

  const handleNewOrder = useCallback(() => {
    router.push(PRIVATE_ROUTES.POS);
  }, [router]);

  const handleBrowserPrint = useCallback(() => {
    window.print();
  }, []);

  const handleThermalPrint = useCallback(async () => {
    if (!orderState || isPrinting) return;

    setIsPrinting(true);
    const order: Order = {
      ...orderState,
      createdAt: convertFirebaseDate(orderState.createdAt),
      updatedAt: convertFirebaseDate(orderState.updatedAt),
    };

    // Obtener tasa BCV del primer pago que la tenga, o fetch de la API
    const paymentBcvRate = payments.find(p => p.bcvRate && p.bcvRate > 0)?.bcvRate;
    let bcvRate = paymentBcvRate || 0;
    if (!bcvRate) {
      try {
        const res = await fetch('/api/bcv-rate');
        const data = await res.json();
        if (data.success && data.rate) bcvRate = data.rate;
      } catch { /* usar 0 */ }
    }

    const result = await printThermalReceipt(order, payments, {
      bcvRate,
      tipAmount,
      customerName,
      customerRif,
    });

    if (!result.success) {
      console.warn('[ThermalPrint]', result.error);
      setPrinterOnline(false);
    } else {
      setPrinterOnline(true);
    }

    setIsPrinting(false);
    return result;
  }, [orderState, payments, isPrinting, tipAmount]);

  const isPageLoading = orderLoading || !orderState;

  if (isPageLoading) {
    return (
      <div className="container mx-auto p-8 max-w-4xl flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-3 text-dim">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-brand" />
          <span>Cargando recibo...</span>
        </div>
      </div>
    );
  }

  const order: Order = {
    ...orderState,
    createdAt: convertFirebaseDate(orderState.createdAt),
    updatedAt: convertFirebaseDate(orderState.updatedAt),
  };

  return (
    <div className="container mx-auto p-4 max-w-4xl">
      <div className="no-print flex justify-between items-center bg-surface border border-line p-5 rounded-2xl shadow-sm mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2.5 rounded-xl hover:bg-elevated transition-colors text-dim hover:text-content bg-page border border-line"
            title="Volver"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-black bg-gradient-to-r from-brand to-brand-light bg-clip-text text-transparent">
              Orden Completada #{orderId.slice(0, 6)}
            </h1>
            <div className="flex items-center gap-3 mt-1.5">
              <span className="text-sm font-medium text-dim">
                El pago ha sido registrado exitosamente
              </span>
              {/* Printer status indicator */}
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
                  printerOnline === null
                    ? 'bg-elevated text-dim border border-line'
                    : printerOnline
                      ? 'bg-ok/10 text-ok border border-ok/20'
                      : 'bg-danger/10 text-danger border border-danger/20'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    printerOnline === null
                      ? 'bg-dim'
                      : printerOnline
                        ? 'bg-ok'
                        : 'bg-danger'
                  }`}
                />
                {printerOnline === null
                  ? 'Verificando impresora...'
                  : printerOnline
                    ? 'Impresora Lista'
                    : 'Impresora Desconectada'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={handleNewOrder} className="!bg-page hover:!bg-elevated">
            Nueva Orden
          </Button>
          <Button variant="outline" onClick={handleBrowserPrint} className="!bg-page hover:!bg-elevated">
            Descargar PDF
          </Button>
          {printerOnline && (
            <Button
              variant="primary"
              onClick={handleThermalPrint}
              disabled={isPrinting}
            >
              {isPrinting ? 'Imprimiendo...' : 'Imprimir Ticket'}
            </Button>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto flex justify-center">
        <Receipt 
           order={order} 
           payments={payments} 
           waiterName={waiterName} 
           tipAmount={tipAmount} 
           customerName={customerName}
           customerRif={customerRif}
        />
      </div>
    </div>
  );
}
