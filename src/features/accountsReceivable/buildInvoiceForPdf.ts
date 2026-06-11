import { api } from '@/services/api/apiClient';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import { Order } from '@/modelTypes/order';
import { getDisplayOrderNumber } from '@/shared/utils/orderNumber';

type InvoiceItem = {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
};

const longDate = (d: Date | string) =>
  new Date(d).toLocaleDateString('es-VE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

// Dado un accountReceivable (consolidado o no), hace los fetches necesarios
// y construye un invoice listo para pasar a generateInvoicePDF. Para consolidados
// agrega items de todas las ordenes fusionadas con section headers (quantity: -1
// que pdfGenerator renderiza con colspan 4).
export async function buildInvoiceForPdf(account: AccountReceivable) {
  const orderIds: string[] =
    account.isConsolidated && account.mergedOrderIds?.length
      ? account.mergedOrderIds.filter(Boolean)
      : account.orderId
        ? [account.orderId]
        : [];

  const orderResults = await Promise.all(
    orderIds.map((oid) =>
      api.get<Order>(`/api/orders/${oid}`).catch(() => null),
    ),
  );
  const orders = orderResults.filter((o): o is Order => !!o);

  const mergedOrder =
    orders.length > 1
      ? {
          ...orders[0],
          items: orders.flatMap((o) => o.items),
          subtotal: orders.reduce((s, o) => s + o.subtotal, 0),
          serviceCharge: orders.reduce(
            (s, o) => s + (o.serviceCharge ?? 0),
            0,
          ),
          total: orders.reduce((s, o) => s + o.total, 0),
        }
      : orders[0];

  const invoiceItems: InvoiceItem[] =
    orders.length > 1
      ? [...orders]
          .sort(
            (a, b) =>
              new Date(a.createdAt).getTime() -
              new Date(b.createdAt).getTime(),
          )
          .flatMap((o) => {
            const displayNumber = getDisplayOrderNumber(o);
            const dateStr = longDate(o.createdAt);
            const alias = o.customerAlias?.trim();
            const headerText = alias
              ? `Factura ${displayNumber}  ·  ${dateStr}  ·  Cliente: ${alias}`
              : `Factura ${displayNumber}  ·  ${dateStr}`;
            return [
              {
                description: headerText,
                quantity: -1,
                unitPrice: 0,
                total: 0,
              },
              ...o.items.map((item) => ({
                description: item.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: item.total,
              })),
            ];
          })
      : (mergedOrder?.items.map((item) => ({
          description: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.total,
        })) ?? []);

  const invoiceNumber =
    orders.length > 1
      ? `${account.invoiceNumber} (Consolidada ${orders.length} ords)`
      : account.invoiceNumber;

  const invoice = {
    id: account.id,
    invoiceNumber,
    customerName: account.customerName,
    customerId: account.customerId,
    status: account.status,
    items: invoiceItems,
    subtotal: mergedOrder?.subtotal ?? account.amount,
    tax: mergedOrder?.tax ?? 0,
    total: account.amount,
    createdAt: account.createdAt,
    dueDate: account.dueDate,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;

  return { invoice, orders, isConsolidated: orders.length > 1 };
}
