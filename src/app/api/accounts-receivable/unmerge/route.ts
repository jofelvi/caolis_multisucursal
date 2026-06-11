import { NextResponse } from 'next/server';
import { unmergeAccountReceivable } from '@/services/firebase/genericServices';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { accountId?: string };
    const { accountId } = body;

    if (!accountId) {
      return NextResponse.json(
        { error: 'Se requiere el ID de la cuenta consolidada' },
        { status: 400 },
      );
    }

    await unmergeAccountReceivable(accountId);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
