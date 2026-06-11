/**
 * Firestore REST API Service
 * Reemplaza el SDK de Firebase con llamadas HTTP directas
 * Funciona tanto en cliente como en servidor
 *
 * Incluye cache en memoria con TTL para reducir llamadas repetidas
 */

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

// ============================================
// Cache en memoria con TTL
// ============================================
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const CACHE_TTL_MS = 30_000; // 30 segundos
const cache = new Map<string, CacheEntry<unknown>>();

// ============================================
// Deduplicacion de requests en vuelo
// Evita peticiones HTTP duplicadas cuando se llama
// la misma funcion multiples veces en paralelo
// ============================================
const inflightRequests = new Map<string, Promise<unknown>>();

function dedup<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflightRequests.get(key);
  if (existing) return existing as Promise<T>;

  const promise = fn().finally(() => {
    inflightRequests.delete(key);
  });

  inflightRequests.set(key, promise);
  return promise;
}

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

/** Invalida cache de una coleccion (tras crear/actualizar/eliminar) */
function invalidateCollection(collectionName: string): void {
  const prefix = `col:${collectionName}`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

/** Invalida cache de un documento especifico */
function invalidateDocument(collectionName: string, docId: string): void {
  cache.delete(`col:${collectionName}:doc:${docId}`);
  cache.delete(`col:${collectionName}:all`);
}

/** Invalida todo el cache (usar con precaucion) */
export function invalidateAllCache(): void {
  cache.clear();
}

// Tipos para valores de Firestore REST API
type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values: FirestoreValue[] } }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

type FirestoreFields = Record<string, FirestoreValue>;

// Convertir valor JS a formato Firestore REST
function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map(toFirestoreValue),
      },
    };
  }
  if (typeof value === 'object') {
    const fields: FirestoreFields = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

// Convertir valor Firestore REST a JS
function fromFirestoreValue(value: FirestoreValue): unknown {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return parseInt(value.integerValue, 10);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('arrayValue' in value) {
    return (value.arrayValue.values || []).map(fromFirestoreValue);
  }
  if ('mapValue' in value) {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue.fields || {})) {
      result[k] = fromFirestoreValue(v);
    }
    return result;
  }
  return null;
}

// Convertir documento Firestore a objeto JS
function documentToObject<T>(doc: { name: string; fields?: FirestoreFields }): T {
  const id = doc.name.split('/').pop() || '';
  const data: Record<string, unknown> = { id };

  if (doc.fields) {
    for (const [key, value] of Object.entries(doc.fields)) {
      data[key] = fromFirestoreValue(value);
    }
  }

  return data as T;
}

// Convertir objeto JS a campos Firestore
function objectToFields(obj: Record<string, unknown>): FirestoreFields {
  const fields: FirestoreFields = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key !== 'id' && value !== undefined) {
      fields[key] = toFirestoreValue(value);
    }
  }
  return fields;
}

// GET - Obtener todos los documentos de una colección (con cache + dedup + paginación)
export async function getAllDocuments<T>(collectionName: string): Promise<T[]> {
  const cacheKey = `col:${collectionName}:all`;
  const cached = getCached<T[]>(cacheKey);
  if (cached) return cached;

  return dedup(cacheKey, async () => {
    const allDocs: T[] = [];
    let pageToken: string | null = null;

    do {
      let url = `${BASE_URL}/${collectionName}?key=${API_KEY}&pageSize=300`;
      if (pageToken) url += `&pageToken=${pageToken}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        const error = await response.text();
        console.error(`[FirestoreREST] Error getting ${collectionName}:`, error);
        throw new Error(`Failed to get documents from ${collectionName}`);
      }

      const data = await response.json();
      const documents: { name: string; fields?: FirestoreFields }[] = data.documents || [];

      for (const doc of documents) {
        allDocs.push(documentToObject<T>(doc));
      }

      pageToken = data.nextPageToken ?? null;
    } while (pageToken);

    setCache(cacheKey, allDocs);
    return allDocs;
  });
}

// GET - Obtener un documento por ID (con cache)
export async function getDocumentById<T>(
  collectionName: string,
  docId: string
): Promise<T | null> {
  const cacheKey = `col:${collectionName}:doc:${docId}`;
  const cached = getCached<T | null>(cacheKey);
  if (cached !== null) return cached;

  const url = `${BASE_URL}/${collectionName}/${docId}?key=${API_KEY}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error getting document:`, error);
    throw new Error(`Failed to get document ${docId}`);
  }

  const doc = await response.json();
  const result = documentToObject<T>(doc);
  setCache(cacheKey, result);
  return result;
}

// POST - Crear nuevo documento (ID autogenerado)
export async function createDocument<T extends { id?: string }>(
  collectionName: string,
  data: Omit<T, 'id'>
): Promise<T> {
  const url = `${BASE_URL}/${collectionName}?key=${API_KEY}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: objectToFields(data as Record<string, unknown>),
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error creating document:`, error);
    throw new Error(`Failed to create document in ${collectionName}`);
  }

  const doc = await response.json();
  invalidateCollection(collectionName);
  return documentToObject<T>(doc);
}

// PATCH - Crear documento con ID específico
export async function createDocumentWithId<T extends { id: string }>(
  collectionName: string,
  docId: string,
  data: Omit<T, 'id'>
): Promise<T> {
  const url = `${BASE_URL}/${collectionName}/${docId}?key=${API_KEY}`;

  const response = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: objectToFields(data as Record<string, unknown>),
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error creating document with ID:`, error);
    throw new Error(`Failed to create document ${docId}`);
  }

  const doc = await response.json();
  invalidateCollection(collectionName);
  return documentToObject<T>(doc);
}

// PATCH - Actualizar documento existente
export async function updateDocument<T>(
  collectionName: string,
  docId: string,
  data: Partial<T>
): Promise<void> {
  const fields = objectToFields(data as Record<string, unknown>);
  const fieldPaths = Object.keys(fields)
    .map((f) => `updateMask.fieldPaths=${f}`)
    .join('&');

  const url = `${BASE_URL}/${collectionName}/${docId}?${fieldPaths}&key=${API_KEY}`;

  const response = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error updating document:`, error);
    throw new Error(`Failed to update document ${docId}`);
  }

  // Invalida toda la colección (incluyendo caché de queries) para evitar datos obsoletos
  invalidateCollection(collectionName);
}

// DELETE - Eliminar documento
export async function deleteDocument(
  collectionName: string,
  docId: string
): Promise<void> {
  const url = `${BASE_URL}/${collectionName}/${docId}?key=${API_KEY}`;

  const response = await fetch(url, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error deleting document:`, error);
    throw new Error(`Failed to delete document ${docId}`);
  }

  invalidateCollection(collectionName);
}

// Operadores soportados por Firestore REST API
type FirestoreOperator = 'EQUAL' | 'NOT_EQUAL' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'ARRAY_CONTAINS' | 'IN' | 'NOT_IN' | 'ARRAY_CONTAINS_ANY';

// Query - Buscar documentos con filtro (con cache + dedup)
export async function queryDocuments<T>(
  collectionName: string,
  fieldPath: string,
  operator: FirestoreOperator,
  value: unknown
): Promise<T[]> {
  const cacheKey = `col:${collectionName}:q:${fieldPath}:${operator}:${JSON.stringify(value)}`;
  const cached = getCached<T[]>(cacheKey);
  if (cached) return cached;

  return dedup(cacheKey, async () => {
    const url = `${BASE_URL}:runQuery?key=${API_KEY}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collectionName }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: operator,
              value: toFirestoreValue(value),
            },
          },
        },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error(`[FirestoreREST] Error querying ${collectionName}:`, error);
      throw new Error(`Failed to query ${collectionName}`);
    }

    const results = await response.json();

    const result = results
      .filter((r: { document?: unknown }) => r.document)
      .map((r: { document: { name: string; fields?: FirestoreFields } }) =>
        documentToObject<T>(r.document)
      );

    setCache(cacheKey, result);
    return result;
  });
}

// Query con múltiples condiciones (AND)
export async function queryDocumentsMultiple<T>(
  collectionName: string,
  conditions: Array<{
    fieldPath: string;
    operator: FirestoreOperator;
    value: unknown;
  }>
): Promise<T[]> {
  const url = `${BASE_URL}:runQuery?key=${API_KEY}`;

  const filters = conditions.map((c) => ({
    fieldFilter: {
      field: { fieldPath: c.fieldPath },
      op: c.operator,
      value: toFirestoreValue(c.value),
    },
  }));

  const where =
    filters.length === 1
      ? filters[0]
      : {
          compositeFilter: {
            op: 'AND',
            filters,
          },
        };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        where,
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`[FirestoreREST] Error querying ${collectionName}:`, error);
    throw new Error(`Failed to query ${collectionName}`);
  }

  const results = await response.json();

  return results
    .filter((r: { document?: unknown }) => r.document)
    .map((r: { document: { name: string; fields?: FirestoreFields } }) =>
      documentToObject<T>(r.document)
    );
}
