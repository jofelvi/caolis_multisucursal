import { NextResponse } from 'next/server';
import { getPriceBcv } from '@/shared/utils/getPriceDolar';

// Caché en servidor: la tasa BCV no cambia más de una vez al día.
// 30 min de TTL evita decenas de fetch externos por sesión de caja.
const CACHE_TTL_MS = 30 * 60 * 1000;
let serverCache: { rate: number; source: string; fetchedAt: number } | null = null;

export async function GET() {
  try {
    // Servir desde caché si está fresco
    if (serverCache && Date.now() - serverCache.fetchedAt < CACHE_TTL_MS) {
      return NextResponse.json({
        rate: serverCache.rate,
        source: serverCache.source,
        timestamp: new Date(serverCache.fetchedAt).toISOString(),
        success: true,
        cached: true,
      });
    }

    const result = await getPriceBcv();
    const numericRate = parseFloat(result.rate);

    if (isNaN(numericRate) || numericRate <= 0) {
      throw new Error('Tasa BCV inválida: ' + result.rate);
    }

    serverCache = { rate: numericRate, source: result.source, fetchedAt: Date.now() };

    const isDefaultRate = result.source === 'default (fallback)';

    return NextResponse.json({
      rate: numericRate,
      source: isDefaultRate ? 'default' : result.source,
      sourceDetail: result.source,
      timestamp: new Date().toISOString(),
      success: true,
      cached: false,
    });
  } catch (error) {
    return NextResponse.json(
      {
        rate: null,
        source: 'error',
        sourceDetail: 'critical error',
        timestamp: new Date().toISOString(),
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
