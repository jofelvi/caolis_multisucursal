import * as admin from 'firebase-admin';
import path from 'path';
import fs from 'fs';

const PRINT_SERVICE_URL = 'http://127.0.0.1:6441';
const COLLECTION_NAME = 'print_queue';
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hora

let db: admin.firestore.Firestore;

function initFirebase(): boolean {
  // Intentar varias rutas posibles para el serviceAccountKey
  const candidates = [
    path.join(__dirname, '..', '..', 'serviceAccountKey.json'),
    path.join(process.cwd(), 'serviceAccountKey.json'),
    path.join(process.cwd(), '..', 'serviceAccountKey.json'),
  ];

  let keyPath: string | null = null;
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      keyPath = candidate;
      break;
    }
  }

  if (!keyPath) {
    console.warn('[PrintQueue] No se encontro serviceAccountKey.json — cola de impresion desactivada.');
    console.warn('[PrintQueue] Rutas buscadas:');
    for (const c of candidates) console.warn(`  - ${c}`);
    return false;
  }

  console.log(`[PrintQueue] serviceAccountKey.json encontrado en: ${keyPath}`);

  try {
    const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf-8'));

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });

    db = admin.firestore();
    return true;
  } catch (error) {
    console.error('[PrintQueue] Error inicializando Firebase:', error);
    return false;
  }
}

async function processJob(docSnap: admin.firestore.DocumentSnapshot): Promise<void> {
  const data = docSnap.data();
  if (!data) return;

  const { type, payload } = data as {
    type: 'receipt' | 'comanda' | 'precuenta';
    payload: Record<string, unknown>;
  };

  const docRef = db.collection(COLLECTION_NAME).doc(docSnap.id);

  // Marcar como procesando para evitar duplicados
  await docRef.update({ status: 'processing' });

  const endpointMap: Record<string, string> = {
    receipt: '/print',
    comanda: '/print-comanda',
    precuenta: '/print-precuenta',
  };
  const endpoint = endpointMap[type] ?? '/print';

  try {
    const response = await fetch(`${PRINT_SERVICE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    await docRef.update({
      status: 'completed',
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const orderNumber = (payload.orderNumber as string) ?? docSnap.id.slice(-6);
    const typeLabels: Record<string, string> = { receipt: 'Recibo', comanda: 'Comanda', precuenta: 'Precuenta' };
    console.log(`[PrintQueue] ${typeLabels[type] ?? type} #${orderNumber} impreso OK`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    console.error(`[PrintQueue] Error imprimiendo ${type}:`, message);

    await docRef.update({
      status: 'error',
      error: message,
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
}

async function cleanupOldJobs(): Promise<void> {
  try {
    const oneHourAgo = new Date(Date.now() - CLEANUP_INTERVAL_MS);
    const snapshot = await db
      .collection(COLLECTION_NAME)
      .where('status', 'in', ['completed', 'error'])
      .where('processedAt', '<', oneHourAgo)
      .limit(50)
      .get();

    if (snapshot.empty) return;

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    console.log(`[PrintQueue] Limpieza: ${snapshot.size} trabajos eliminados`);
  } catch (error) {
    console.error('[PrintQueue] Error en limpieza:', error);
  }
}

export function startPrintQueueListener(): void {
  if (!initFirebase()) return;

  console.log('[PrintQueue] Escuchando cola de impresion en Firestore...');

  db.collection(COLLECTION_NAME)
    .where('status', '==', 'pending')
    .onSnapshot((snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'added') {
          processJob(change.doc).catch((err) => {
            console.error('[PrintQueue] Error procesando trabajo:', err);
          });
        }
      }
    }, (error) => {
      console.error('[PrintQueue] Error en listener:', error);
    });

  // Limpieza periodica de trabajos viejos
  setInterval(cleanupOldJobs, CLEANUP_INTERVAL_MS);
}
