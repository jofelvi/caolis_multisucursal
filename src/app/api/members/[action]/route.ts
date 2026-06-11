import { NextRequest, NextResponse } from 'next/server';
import { getDocumentById } from '@/services/firebase/firestoreRest';

interface MemberData {
  accion: number;
  cedula: string;
  nombre: string;
  creditLimit?: number;
  creditUsed?: number;
  creditMonthsPaid?: number;
}

/**
 * Busca un socio por numero de accion.
 * GET /api/members/1001
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    const { action } = await params;

    if (!action || !/^\d+$/.test(action)) {
      return NextResponse.json(
        { success: false, error: 'Numero de socio invalido' },
        { status: 400 },
      );
    }

    // Los IDs en Firestore son string con padding de 5 digitos (ej: 00004)
    // Acepta el input con o sin padding y normaliza
    const paddedAction = action.padStart(5, '0');
    const member = await getDocumentById<MemberData>('members', paddedAction);

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Socio no encontrado' },
        { status: 404 },
      );
    }

    const creditLimit = member.creditLimit ?? 0;
    const creditUsed = member.creditUsed ?? 0;
    const creditAvailable = Math.max(0, creditLimit - creditUsed);

    return NextResponse.json({
      success: true,
      member: {
        accion: member.accion,
        cedula: member.cedula,
        nombre: member.nombre,
        creditLimit,
        creditUsed,
        creditAvailable,
        creditMonthsPaid: member.creditMonthsPaid ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    console.error('[members GET]', message);
    return NextResponse.json(
      { success: false, error: 'Error al buscar el socio' },
      { status: 500 },
    );
  }
}
