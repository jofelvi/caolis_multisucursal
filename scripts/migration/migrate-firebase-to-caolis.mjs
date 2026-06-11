/**
 * migrate-firebase-to-caolis.mjs
 *
 * Lee de Firebase Firestore (proyecto odinsysnext) via REST API
 * y escribe en MongoDB "caolis" en el VPS, agregando storeId: "caolis".
 *
 * Uso en el VPS:
 *   node scripts/migration/migrate-firebase-to-caolis.mjs
 *
 * Variables de entorno (o editar directamente abajo):
 *   FIREBASE_PROJECT_ID   = odinsysnext
 *   FIREBASE_API_KEY      = AIzaSyA9RlCTktrgCh-E_zex9CPJE1LfBbK6e4E
 *   MONGO_URI             = mongodb://127.0.0.1:27017
 *   STORE_ID              = caolis  (el storeId que se asignara a todos los docs)
 */

import { MongoClient } from 'mongodb';

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'odinsysnext';
const FIREBASE_API_KEY    = process.env.FIREBASE_API_KEY    || 'AIzaSyA9RlCTktrgCh-E_zex9CPJE1LfBbK6e4E';
const MONGO_URI           = process.env.MONGO_URI           || 'mongodb://127.0.0.1:27017';
const TARGET_DB           = 'caolis';
const STORE_ID            = process.env.STORE_ID            || 'caolis';

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

// Colecciones a migrar y su nombre en MongoDB
const COLLECTIONS = [
  'users',
  'orders',
  'products',
  'categories',
  'tables',
  'customers',
  'employees',
  'invoices',
  'payments',
  'suppliers',
  'attendances',
  'purchaseOrders',
  'payroll',
  'budgets',
  'tips',
  'accountReceivables',
  'almacenGeneral',
  'almacenDiario',
  'printLogs',
  'print_queue',
  'chats',
];

// ── Helpers para convertir formato Firestore → JSON plano ─────────────────────

function convertValue(v) {
  if (v.stringValue  !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
  if (v.doubleValue  !== undefined) return parseFloat(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue    !== undefined) return null;
  if (v.timestampValue !== undefined) return new Date(v.timestampValue);
  if (v.arrayValue   !== undefined) return (v.arrayValue.values || []).map(convertValue);
  if (v.mapValue     !== undefined) return convertFields(v.mapValue.fields || {});
  return null;
}

function convertFields(fields) {
  const obj = {};
  for (const [key, val] of Object.entries(fields)) {
    obj[key] = convertValue(val);
  }
  return obj;
}

function firestoreDocToMongo(doc) {
  const id = doc.name.split('/').pop();
  const fields = convertFields(doc.fields || {});
  return { _id: id, ...fields };
}

// ── Fetch paginado de una colección Firestore ──────────────────────────────────

async function fetchCollection(collName) {
  const docs = [];
  let pageToken = null;
  let page = 0;

  do {
    page++;
    let url = `${FIRESTORE_BASE}/${collName}?key=${FIREBASE_API_KEY}&pageSize=300`;
    if (pageToken) url += `&pageToken=${pageToken}`;

    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.text();
      console.warn(`  ⚠ ${collName} p${page}: HTTP ${res.status} — ${err.slice(0,120)}`);
      break;
    }

    const data = await res.json();
    const batch = (data.documents || []).map(firestoreDocToMongo);
    docs.push(...batch);
    pageToken = data.nextPageToken || null;
    if (batch.length > 0) process.stdout.write(`  [${collName}] página ${page}: ${batch.length} docs\n`);
  } while (pageToken);

  return docs;
}

// ── Main ───────────────────────────────────────────────────────────────────────

async function migrate() {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║  Migración Firebase (odinsysnext) → MongoDB caolis   ║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log(`  Firebase project : ${FIREBASE_PROJECT_ID}`);
  console.log(`  MongoDB target   : ${MONGO_URI}/${TARGET_DB}`);
  console.log(`  storeId asignado : ${STORE_ID}`);
  console.log('');

  const client = new MongoClient(MONGO_URI);
  await client.connect();
  const db = client.db(TARGET_DB);

  // ── Seed: tienda inicial ──────────────────────────────────────────────────
  await db.collection('stores').updateOne(
    { storeId: STORE_ID },
    {
      $setOnInsert: {
        storeId: STORE_ID,
        name: "Caolis Bur's",
        rif: '',
        address: 'Maracay, Venezuela',
        phone: '',
        receiptSubtitle: 'Restaurante & Bar',
        receiptFooter: 'Gracias por su preferencia',
        taxPercent: 16,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );
  console.log(`✅ Store "${STORE_ID}" creado/verificado en colección stores\n`);

  let totalDocs = 0;
  let totalErrors = 0;

  for (const collName of COLLECTIONS) {
    console.log(`\n[${collName}] Leyendo de Firebase...`);
    let docs;
    try {
      docs = await fetchCollection(collName);
    } catch (e) {
      console.error(`  ❌ Error leyendo ${collName}: ${e.message}`);
      totalErrors++;
      continue;
    }

    if (docs.length === 0) {
      console.log(`  ℹ vacía, saltando`);
      continue;
    }

    // Agregar storeId a cada documento
    const docsWithStore = docs.map((d) => ({ ...d, storeId: STORE_ID }));

    // Escribir en MongoDB en lotes de 300
    const BATCH = 300;
    let written = 0;
    for (let i = 0; i < docsWithStore.length; i += BATCH) {
      const chunk = docsWithStore.slice(i, i + BATCH);
      const ops = chunk.map((doc) => ({
        replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
      }));
      try {
        const r = await db.collection(collName).bulkWrite(ops, { ordered: false });
        written += r.upsertedCount + r.modifiedCount + r.matchedCount;
      } catch (e) {
        console.error(`  ❌ Error escribiendo batch: ${e.message}`);
        totalErrors++;
      }
    }

    totalDocs += docsWithStore.length;
    console.log(`  ✅ ${docsWithStore.length} docs migrados → MongoDB.${collName}`);
  }

  await client.close();

  console.log('');
  console.log('══════════════════════════════════════════════════════');
  console.log(`  Migración completada`);
  console.log(`  Total documentos : ${totalDocs}`);
  console.log(`  Errores          : ${totalErrors}`);
  console.log(`  DB destino       : ${MONGO_URI}/${TARGET_DB}`);
  console.log('══════════════════════════════════════════════════════');
}

migrate().catch((e) => {
  console.error('❌ Error fatal:', e);
  process.exit(1);
});
