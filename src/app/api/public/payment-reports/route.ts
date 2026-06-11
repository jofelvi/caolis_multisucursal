import { NextRequest, NextResponse } from 'next/server';
import {
  createDocument,
  getDocumentById,
  queryDocuments,
} from '@/services/firebase/firestoreRest';
import { AccountReceivable } from '@/modelTypes/accountReceivable';
import {
  PaymentReport,
  PaymentReportStatusEnum,
} from '@/modelTypes/paymentReport';
import { PaymentMethodEnum } from '@/shared/types/enumShared';
import { isPaymentReferenceUsed } from '@/services/firebase/genericServices';

interface CreatePaymentReportRequest {
  accountReceivableId: string;
  amount: number;
  amountBs?: number;
  method: PaymentMethodEnum;
  reference?: string;
  phone?: string;
  cedula?: string;
  banco?: string;
  destinationAccount?: string; // a que cuenta/telefono llego el pago movil
  paidAt: string;
  notes?: string;
  proofImageUrl: string;
  reporterName?: string;
  reporterPhone?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreatePaymentReportRequest;

    // Validaciones
    if (!body.accountReceivableId) {
      return NextResponse.json(
        { success: false, error: 'accountReceivableId es requerido' },
        { status: 400 },
      );
    }

    if (!body.amount || body.amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'El monto debe ser mayor a 0' },
        { status: 400 },
      );
    }

    if (!body.method) {
      return NextResponse.json(
        { success: false, error: 'El metodo de pago es requerido' },
        { status: 400 },
      );
    }

    if (!body.proofImageUrl) {
      return NextResponse.json(
        { success: false, error: 'La imagen del comprobante es requerida' },
        { status: 400 },
      );
    }

    if (!body.paidAt) {
      return NextResponse.json(
        { success: false, error: 'La fecha de pago es requerida' },
        { status: 400 },
      );
    }

    // Verificar que la cuenta exista
    const account = await getDocumentById<AccountReceivable>(
      'accountReceivables',
      body.accountReceivableId,
    );

    if (!account) {
      return NextResponse.json(
        { success: false, error: 'Cuenta no encontrada' },
        { status: 404 },
      );
    }

    // Validar que el monto no exceda el pendiente
    const pending = (account.amount || 0) - (account.paidAmount || 0);
    if (body.amount > pending + 0.01) {
      return NextResponse.json(
        {
          success: false,
          error: `El monto ($${body.amount.toFixed(2)}) supera el pendiente ($${pending.toFixed(2)})`,
        },
        { status: 400 },
      );
    }

    // Validar referencia unica (pago movil, transferencia, tarjeta)
    if (body.reference && body.reference.trim()) {
      const ref = body.reference.trim();
      // 1. Verificar contra pagos existentes (payments + pagoMoviles)
      const conflict = await isPaymentReferenceUsed(ref);
      if (conflict) {
        return NextResponse.json(
          {
            success: false,
            error: `La referencia ${ref} ya fue registrada en otro pago. Verifica el numero e intenta nuevamente.`,
          },
          { status: 409 },
        );
      }
      // 2. Verificar contra reportes previos (pendientes o aprobados)
      const existingReports = await queryDocuments<PaymentReport>(
        'paymentReports',
        'reference',
        'EQUAL',
        ref,
      );
      const conflictingReport = existingReports.find(
        (r) => r.status !== PaymentReportStatusEnum.REJECTED,
      );
      if (conflictingReport) {
        return NextResponse.json(
          {
            success: false,
            error: `La referencia ${ref} ya fue reportada anteriormente. Si es un pago distinto, usa otra referencia.`,
          },
          { status: 409 },
        );
      }
    }

    // Crear el reporte
    const reportData: Omit<PaymentReport, 'id'> = {
      accountReceivableId: body.accountReceivableId,
      invoiceNumber: account.invoiceNumber,
      customerId: account.customerId,
      customerName: account.customerName,
      amount: body.amount,
      amountBs: body.amountBs ?? null,
      method: body.method,
      reference: body.reference || null,
      phone: body.phone || null,
      cedula: body.cedula || null,
      banco: body.banco || null,
      destinationAccount: body.destinationAccount || null,
      paidAt: new Date(body.paidAt),
      notes: body.notes || null,
      proofImageUrl: body.proofImageUrl,
      status: PaymentReportStatusEnum.PENDING_REVIEW,
      reportedAt: new Date(),
      reviewedAt: null,
      reviewedBy: null,
      rejectionReason: null,
      reporterName: body.reporterName || null,
      reporterPhone: body.reporterPhone || null,
    };

    const created = await createDocument<PaymentReport>(
      'paymentReports',
      reportData,
    );

    return NextResponse.json({
      success: true,
      reportId: created.id,
      message: 'Reporte de pago registrado. El equipo lo verificara y notificara.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    console.error('[public payment-reports POST]', message);
    return NextResponse.json(
      { success: false, error: 'Error al guardar el reporte' },
      { status: 500 },
    );
  }
}
