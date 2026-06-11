import { NextResponse } from 'next/server';
import { mergeAccountsReceivable } from '@/services/firebase/genericServices';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { accountIds?: string[] };
    const { accountIds } = body;

    if (!accountIds || !Array.isArray(accountIds) || accountIds.length < 2) {
      return NextResponse.json(
        { error: 'Se requieren al menos 2 IDs de cuentas' },
        { status: 400 },
      );
    }

    const newId = await mergeAccountsReceivable(accountIds);
    return NextResponse.json({ id: newId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
