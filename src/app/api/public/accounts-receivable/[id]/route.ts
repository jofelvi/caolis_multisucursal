import { NextRequest, NextResponse } from 'next/server';
import { getDocumentById } from '@/services/firebase/firestoreRest';
import { AccountReceivable } from '@/modelTypes/accountReceivable';

/**
 * Endpoint publico para obtener informacion limitada de una cuenta por cobrar.
 * Usado en el formulario publico de reporte de pago.
 *
 * Retorna solo los campos necesarios para mostrar al cliente:
 * - Numero de factura
 * - Nombre del cliente
 * - Monto total, pagado y pendiente
 * - Fecha de vencimiento
 * - Estado
 *
 * NO retorna: descripcion completa, datos internos, etc.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    if (!id || id.length < 3) {
      return NextResponse.json(
        { success: false, error: 'ID invalido' },
        { status: 400 },
      );
    }

    const account = await getDocumentById<AccountReceivable>(
      'accountReceivables',
      id,
    );

    if (!account) {
      return NextResponse.json(
        { success: false, error: 'Cuenta no encontrada' },
        { status: 404 },
      );
    }

    // Solo retornar campos publicos
    const pending = (account.amount || 0) - (account.paidAmount || 0);
    return NextResponse.json({
      success: true,
      account: {
        id: account.id,
        invoiceNumber: account.invoiceNumber,
        customerName: account.customerName,
        amount: account.amount,
        paidAmount: account.paidAmount,
        pending,
        dueDate: account.dueDate,
        status: account.status,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    console.error('[public accounts-receivable GET]', message);
    return NextResponse.json(
      { success: false, error: 'Error al cargar la cuenta' },
      { status: 500 },
    );
  }
}
