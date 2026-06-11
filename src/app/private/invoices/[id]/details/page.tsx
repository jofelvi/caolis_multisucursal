'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/shared/card/card';
import { Badge } from '@/components/shared/badge/badge';
import { formatDate, formatDateTime } from '@/shared/utils/dateHelpers';
import { PRIVATE_ROUTES } from '@/shared';
import { Button } from '@/components/shared/button/Button';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  DollarSign,
  Eye,
  FileText,
  Mail,
  MapPin,
  Package,
  Phone,
  Printer,
  ShoppingCart,
  User,
} from 'lucide-react';
import { InvoiceStatusEnum } from '@/shared';
import { api } from '@/services/api/apiClient';
import { Invoice } from '@/modelTypes/invoice';
import { Order } from '@/modelTypes/order';
import { Customer } from '@/modelTypes/customer';
import { User as UserModel } from '@/modelTypes/user';
import { Payment } from '@/modelTypes/payment';
import { Product } from '@/modelTypes/product';
import { OrderItem } from '@/modelTypes/orderItem';
import { printThermalReceipt, checkPrintService } from '@/features/pos/services/thermalPrintService';
import PDFDownloadButton from '@/features/invoices/PDFDownloadButton';
import Loader from '@/components/shared/Loader/Loader';

interface EnrichedOrderItem extends OrderItem {
  product?: Product;
}

interface InvoiceDetailData {
  invoice: Invoice;
  order?: Order | null;
  customer?: Customer | null;
  user?: UserModel | null;
  enrichedItems: EnrichedOrderItem[];
  payments: Payment[];
  totalPaid: number;
}

export default function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [invoiceDetails, setInvoiceDetails] =
    useState<InvoiceDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isReprinting, setIsReprinting] = useState(false);

  useEffect(() => {
    const loadInvoiceDetails = async () => {
      try {
        const details = await api.get<InvoiceDetailData>(`/api/invoices/${id}/details`);
        if (!details) {
          router.push(PRIVATE_ROUTES.INVOICES);
          return;
        }

        setInvoiceDetails(details);
      } catch (error) {
        console.error('Error loading invoice details:', error);
        router.push(PRIVATE_ROUTES.INVOICES);
      } finally {
        setIsLoading(false);
      }
    };

    void loadInvoiceDetails();
  }, [id, router]);

  const handleReprint = async () => {
    if (!invoiceDetails) return;
    setIsReprinting(true);
    try {
      const available = await checkPrintService();
      if (!available) {
        alert('Servicio de impresion no disponible. Verifica que el print service este corriendo.');
        return;
      }
      const { invoice: inv, payments: pmts } = invoiceDetails;
      const orderForPrint = {
        ...inv,
        items: (inv.items || []).map((item) => ({
          ...item,
          name: item.name || item.description || '',
          unitPrice: item.unitPrice,
          total: item.total,
          quantity: item.quantity,
        })),
      };
      const result = await printThermalReceipt(orderForPrint as Parameters<typeof printThermalReceipt>[0], pmts, {
        customerName: inv.customerName || customer?.name || undefined,
        customerRif: inv.customerRif || undefined,
      });
      if (result.success) {
        alert('Factura enviada a la impresora');
      } else {
        alert('Error al reimprimir: ' + (result.error || 'Error desconocido'));
      }
    } catch (err) {
      alert('Error al reimprimir: ' + (err instanceof Error ? err.message : 'Error desconocido'));
    } finally {
      setIsReprinting(false);
    }
  };

  if (isLoading) {
    return <Loader text="Cargando detalles de factura..." />;
  }

  if (!invoiceDetails) {
    return <div>Factura no encontrada</div>;
  }

  const { invoice, order, customer, user, enrichedItems, payments, totalPaid } =
    invoiceDetails;

  // Payment methods summary (inline, was invoiceDetailService.getPaymentMethodsSummary)
  const paymentMethodsSummary = (() => {
    const summary = new Map<string, { amount: number; count: number }>();
    payments.forEach((payment) => {
      const method = payment.method || 'No especificado';
      const existing = summary.get(method) || { amount: 0, count: 0 };
      summary.set(method, {
        amount: existing.amount + (payment.amount || 0),
        count: existing.count + 1,
      });
    });
    return Array.from(summary.entries()).map(([method, data]) => ({
      method,
      amount: data.amount,
      count: data.count,
    }));
  })();

  const isFullyPaid = totalPaid >= (invoice.total || 0);
  const pendingBalance = Math.max(0, (invoice.total || 0) - totalPaid);

  const getStatusVariant = (status: InvoiceStatusEnum) => {
    switch (status) {
      case InvoiceStatusEnum.PAID:
        return 'success';
      case InvoiceStatusEnum.PENDING:
        return 'warning';
      case InvoiceStatusEnum.OVERDUE:
        return 'destructive';
      case InvoiceStatusEnum.CANCELLED:
        return 'secondary';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: InvoiceStatusEnum) => {
    switch (status) {
      case InvoiceStatusEnum.PAID:
        return 'Pagada';
      case InvoiceStatusEnum.PENDING:
        return 'Pendiente';
      case InvoiceStatusEnum.OVERDUE:
        return 'Vencida';
      case InvoiceStatusEnum.CANCELLED:
        return 'Cancelada';
      default:
        return status;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-page via-surface to-elevated">
      <div className="container mx-auto p-6">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-brand to-brand/80 bg-clip-text text-transparent">
              Detalle de Factura
            </h1>
            <p className="text-brand/80 mt-1">
              Factura #{invoice.invoiceNumber || invoice.id}
            </p>
          </div>
          <div className="flex space-x-3">
            <Button
              variant="outline"
              onClick={() => void handleReprint()}
              disabled={isReprinting}
              className="border-accent text-accent hover:bg-accent/10"
            >
              <Printer className="w-4 h-4 mr-2" />
              {isReprinting ? 'Imprimiendo...' : 'Reimprimir Factura'}
            </Button>
            <PDFDownloadButton invoice={invoice} customer={customer} />
            <Button variant="outline" onClick={() => window.print()}>
              <Eye className="w-4 h-4 mr-2" />
              Vista Previa
            </Button>
            <Link href={PRIVATE_ROUTES.INVOICES}>
              <Button variant="ghost">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Volver
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Información principal */}
          <div className="lg:col-span-2">
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50">
              <CardHeader>
                <CardTitle className="flex justify-between items-center">
                  <span className="text-content flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Factura #{invoice.invoiceNumber || invoice.id}
                  </span>
                  <div className="flex gap-2">
                    <Badge variant={getStatusVariant(invoice.status)}>
                      {getStatusLabel(invoice.status)}
                    </Badge>
                    {isFullyPaid ? (
                      <Badge variant="success">Pagada Completamente</Badge>
                    ) : (
                      <Badge variant="warning">
                        Pendiente: ${pendingBalance.toFixed(2)}
                      </Badge>
                    )}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Información del cliente */}
                <div className="bg-gradient-to-br from-page to-elevated p-6 rounded-xl border border-line">
                  <h3 className="text-lg font-semibold text-content mb-4">
                    Información del Cliente
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 bg-gradient-to-br from-brand to-brand/80 rounded-lg flex items-center justify-center">
                        <User className="h-5 w-5 text-white" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-brand mb-1">
                          Nombre del Cliente
                        </p>
                        <p className="font-semibold text-content text-lg">
                          {invoice.customerName || customer?.name || 'Cliente no especificado'}
                        </p>
                        {invoice.customerRif && (
                          <p className="text-sm font-medium text-dim mt-1">
                            RIF: {invoice.customerRif}
                          </p>
                        )}
                        {customer?.id && (
                          <p className="text-xs text-brand mt-1">
                            ID: {customer.id.slice(0, 8)}
                          </p>
                        )}
                        {user && (
                          <p className="text-xs text-brand mt-1">
                            Atendido por: {user.name}
                          </p>
                        )}
                      </div>
                    </div>

                    {customer?.email && (
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-brand to-brand/70 rounded-lg flex items-center justify-center">
                          <Mail className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-brand mb-1">
                            Email
                          </p>
                          <p className="font-semibold text-content">
                            {customer.email}
                          </p>
                        </div>
                      </div>
                    )}

                    {customer?.phone && (
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-ok to-ok/80 rounded-lg flex items-center justify-center">
                          <Phone className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-brand mb-1">
                            Teléfono
                          </p>
                          <p className="font-semibold text-content">
                            {customer.phone}
                          </p>
                        </div>
                      </div>
                    )}

                    {customer?.address && (
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-accent to-brand rounded-lg flex items-center justify-center">
                          <MapPin className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-brand mb-1">
                            Dirección
                          </p>
                          <p className="font-semibold text-content">
                            {customer.address}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Items de la orden */}
                <div>
                  <h3 className="text-lg font-semibold text-content mb-4 flex items-center gap-2">
                    <ShoppingCart className="h-5 w-5" />
                    Productos de la Orden
                  </h3>
                  <div className="overflow-x-auto bg-surface/90 backdrop-blur-sm rounded-2xl shadow-lg border border-line/50">
                    <table className="min-w-full divide-y divide-brand/10">
                      <thead className="bg-gradient-to-r from-page to-elevated">
                        <tr>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-dim uppercase tracking-wider">
                            Producto
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-dim uppercase tracking-wider">
                            Cantidad
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-dim uppercase tracking-wider">
                            Precio Unitario
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-dim uppercase tracking-wider">
                            Notas
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-dim uppercase tracking-wider">
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-surface/80 divide-y divide-brand/5">
                        {enrichedItems.length > 0 ? (
                          enrichedItems.map((item, index) => (
                            <tr
                              key={index}
                              className="hover:bg-elevated/50 transition-colors duration-200"
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 bg-gradient-to-br from-brand to-brand/80 rounded-lg flex items-center justify-center">
                                    <Package className="h-4 w-4 text-white" />
                                  </div>
                                  <div>
                                    <div className="font-semibold text-content">
                                      {item.product?.name ||
                                        item.name ||
                                        'Producto no encontrado'}
                                    </div>
                                    {item.product?.sku && (
                                      <div className="text-xs text-brand">
                                        SKU: {item.product.sku}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-content font-medium text-center">
                                {item.quantity || 0}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-content font-medium">
                                ${(item.unitPrice || 0).toFixed(2)}
                              </td>
                              <td className="px-6 py-4">
                                {item.notes ? (
                                  <div className="text-xs text-dim italic">
                                    {item.notes}
                                  </div>
                                ) : (
                                  <span className="text-dim">-</span>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-content font-semibold">
                                $
                                {(
                                  (item.quantity || 0) * (item.unitPrice || 0)
                                ).toFixed(2)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-6 py-8 text-center">
                              <div className="text-brand">
                                No hay productos en esta orden
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totales */}
                <div className="bg-gradient-to-br from-brand/5 to-elevated p-6 rounded-xl border border-brand/10">
                  <div className="space-y-3">
                    <div className="flex justify-between text-dim">
                      <span>Subtotal</span>
                      <span className="font-semibold">
                        ${(invoice.subtotal || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-dim">
                      <span>
                        Impuestos (
                        {invoice.subtotal
                          ? ((invoice.tax / invoice.subtotal) * 100).toFixed(0)
                          : '0'}
                        %)
                      </span>
                      <span className="font-semibold">
                        ${(invoice.tax || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="border-t border-line pt-3">
                      <div className="flex justify-between text-xl font-bold text-content">
                        <span>Total Factura</span>
                        <span>${(invoice.total || 0).toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="border-t border-line pt-3 mt-3">
                      <div className="flex justify-between text-lg font-semibold text-ok">
                        <span>Total Pagado</span>
                        <span>${totalPaid.toFixed(2)}</span>
                      </div>
                      {pendingBalance > 0 && (
                        <div className="flex justify-between text-lg font-semibold text-danger mt-2">
                          <span>Saldo Pendiente</span>
                          <span>${pendingBalance.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Panel lateral con información adicional */}
          <div className="space-y-6">
            {/* Información de fechas */}
            <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50">
              <CardHeader>
                <CardTitle className="text-content">
                  Información de Fechas
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-cyan-500 rounded-lg flex items-center justify-center">
                    <Calendar className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-brand mb-1">
                      Fecha de Creación
                    </p>
                    <p className="font-semibold text-content">
                      {formatDateTime(invoice.createdAt)}
                    </p>
                  </div>
                </div>

                {invoice.dueDate && (
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-accent to-accent/80 rounded-lg flex items-center justify-center">
                      <Calendar className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-accent mb-1">
                        Fecha de Vencimiento
                      </p>
                      <p className="font-semibold text-accent">
                        {formatDate(invoice.dueDate)}
                      </p>
                    </div>
                  </div>
                )}

                {invoice.paidAt && (
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-ok to-ok/80 rounded-lg flex items-center justify-center">
                      <DollarSign className="h-5 w-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-ok mb-1">
                        Fecha de Pago
                      </p>
                      <p className="font-semibold text-ok">
                        {formatDateTime(invoice.paidAt)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Información adicional de la factura */}
                <div className="border-t border-line pt-4">
                  <div className="grid grid-cols-1 gap-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-brand">ID de Factura:</span>
                      <span className="font-mono text-content">
                        {invoice.id.slice(0, 12)}...
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-brand">Número de Factura:</span>
                      <span className="font-semibold text-content">
                        #{invoice.invoiceNumber}
                      </span>
                    </div>
                    {invoice.orderId && (
                      <div className="flex justify-between">
                        <span className="text-brand">ID de Orden:</span>
                        <span className="font-mono text-content">
                          {invoice.orderId.slice(0, 12)}...
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Información de la orden relacionada */}
            {order && (
              <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50">
                <CardHeader>
                  <CardTitle className="text-content">
                    Orden Relacionada
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-brand">
                      ID de Orden
                    </p>
                    <p className="font-semibold text-content">
                      #{order.id.slice(0, 8)}
                    </p>
                    <div className="space-y-3 mt-4">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-brand">Estado:</span>
                          <p className="font-semibold text-content">
                            {order.status}
                          </p>
                        </div>
                        <div>
                          <span className="text-brand">Total:</span>
                          <p className="font-semibold text-content">
                            ${(order.total || 0).toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <Link href={PRIVATE_ROUTES.ORDERS}>
                        <Button variant="outline" size="sm" className="w-full">
                          <Eye className="w-3 h-3 mr-2" />
                          Ver Orden Completa
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Métodos de Pago */}
            {paymentMethodsSummary.length > 0 && (
              <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50">
                <CardHeader>
                  <CardTitle className="text-content flex items-center gap-2">
                    <CreditCard className="h-5 w-5" />
                    Métodos de Pago
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {paymentMethodsSummary.map((payment, index) => (
                      <div
                        key={index}
                        className="flex justify-between items-center p-3 bg-gradient-to-r from-page to-elevated rounded-lg"
                      >
                        <div>
                          <span className="font-medium text-content">
                            {payment.method}
                          </span>
                          <span className="text-xs text-brand ml-2">
                            ({payment.count} pago{payment.count > 1 ? 's' : ''})
                          </span>
                        </div>
                        <span className="font-semibold text-content">
                          ${payment.amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                    <div className="border-t border-line pt-3">
                      <div className="flex justify-between font-semibold text-content">
                        <span>Total Pagado:</span>
                        <span>${totalPaid.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Notas adicionales */}
            {invoice.notes && (
              <Card className="bg-surface/90 backdrop-blur-sm shadow-xl border border-line/50">
                <CardHeader>
                  <CardTitle className="text-content">Notas</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-content">{invoice.notes}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
