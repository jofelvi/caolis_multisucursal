import { NextResponse } from 'next/server';
import { accountReceivableService } from '@/services/firebase/genericServices';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/accounts-receivable/[id]
 *
 * Lee una cuenta por cobrar directamente desde Firestore.
 * Este endpoint local actúa como fallback mientras el VPS externo
 * (caolis-api.odincodex.com) no tenga implementado el endpoint equivalente.
 */
export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    const account = await accountReceivableService.getById(id);

    if (!account) {
      return NextResponse.json({ error: 'Cuenta no encontrada' }, { status: 404 });
    }

    return NextResponse.json(account);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/accounts-receivable/[id]
 *
 * Actualiza una cuenta por cobrar directamente desde Firestore.
 */
export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;
    const body = await request.json() as Record<string, unknown>;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    await accountReceivableService.update(id, body);
    const updated = await accountReceivableService.getById(id);

    return NextResponse.json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/accounts-receivable/[id]
 */
export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    await accountReceivableService.delete(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
