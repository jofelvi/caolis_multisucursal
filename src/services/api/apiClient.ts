import { getSession, signIn } from 'next-auth/react';
import { getActiveStoreId } from '@/shared/store/useStoreConfig';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const DEFAULT_TIMEOUT_MS = 15_000;

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Header de trazabilidad: el backend identifica por X-Client-Type si la request
// viene de web (Next.js POS) o de apk (React Native). Permite correlacionar
// errores en logs con el origen real sin parsear user-agent.
const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? '1.0.0';

// Circuit breaker para 401: cuando la sesion expira, todas las queries de
// React Query empiezan a fallar y se reintentan en loop. El loop puede
// llegar a 100+ req/s desde un solo navegador y tumbar el backend (paso real
// en evento del 25 abril 2026). Si recibimos 401, abrimos el circuito por
// 30s — durante ese rango ninguna request toca al backend, fallan local
// con 401 inmediato. Al mismo tiempo redirigimos al login una sola vez.
let unauthorizedSince = 0;
const UNAUTH_CIRCUIT_MS = 30_000;
let signInTriggered = false;

function isAuthCircuitOpen(): boolean {
  return unauthorizedSince > 0 && Date.now() - unauthorizedSince < UNAUTH_CIRCUIT_MS;
}

function tripAuthCircuit(): void {
  unauthorizedSince = Date.now();
  if (typeof window !== 'undefined' && !signInTriggered) {
    signInTriggered = true;
    // Disparar relogin sin bloquear el throw que sigue
    void signIn(undefined, { callbackUrl: window.location.pathname });
  }
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const session = await getSession();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'X-Client-Type': 'web',
    'X-App-Version': APP_VERSION,
    'X-Store-Id': getActiveStoreId(),
  };

  const accessToken = (session as any)?.accessToken;
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  // Cortocircuito: si el circuito de auth esta abierto, no tocar al backend.
  if (isAuthCircuitOpen()) {
    throw new ApiError(401, 'Sesion expirada, recarga la pagina');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(408, `Request timeout after ${timeoutMs}ms: ${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function checkResponse(res: Response): void {
  if (res.status === 401) {
    tripAuthCircuit();
  }
}

export const api = {
  async get<T>(
    path: string,
    params?: Record<string, string | undefined>,
  ): Promise<T> {
    const url = new URL(`${BASE_URL}${path}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined) url.searchParams.set(k, v);
      });
    }
    const res = await fetchWithTimeout(url.toString(), {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) {
      checkResponse(res);
      throw new ApiError(res.status, await res.text());
    }
    // Leer siempre como texto primero para manejar body vacio aun con
    // content-type JSON. NestJS devuelve 200 sin body cuando el handler
    // retorna null (ej. checkReferenceUsed), y res.json() tira SyntaxError
    // sobre strings vacios. El contrato del endpoint puede mapear null -> null.
    const text = await res.text();
    if (!text) return null as T;
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) return JSON.parse(text) as T;
    return text as unknown as T;
  },

  async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetchWithTimeout(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      checkResponse(res);
      throw new ApiError(res.status, await res.text());
    }
    return res.json();
  },

  async patch<T>(path: string, body: unknown): Promise<T> {
    const res = await fetchWithTimeout(`${BASE_URL}${path}`, {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      checkResponse(res);
      throw new ApiError(res.status, await res.text());
    }
    return res.json();
  },

  async del<T>(path: string): Promise<T | null> {
    const res = await fetchWithTimeout(`${BASE_URL}${path}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) {
      checkResponse(res);
      throw new ApiError(res.status, await res.text());
    }
    // 204 No Content no tiene body — res.json() tiraría SyntaxError
    if (res.status === 204 || res.headers.get('content-length') === '0') {
      return null;
    }
    return res.json();
  },
};

export { ApiError };
