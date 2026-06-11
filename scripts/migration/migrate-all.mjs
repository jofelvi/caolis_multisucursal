/**
 * Script de Migración Completa: Firestore → MongoDB
 *
 * Copia FIEL de todos los documentos, sin pérdida de datos.
 * Mantiene los mismos IDs de documento de Firestore como _id en MongoDB.
 *
 * Uso:
 *   node scripts/migration/migrate-all.mjs
 *
 * Requisitos:
 *   - Firebase Admin SDK (se usa REST API para no requerir serviceAccountKey)
 *   - MongoDB corriendo en MONGODB_URI
 *   - Variables de entorno en .env.local (NEXT_PUBLIC_FIREBASE_*)
 */

import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Cargar .env.local del proyecto
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arena';

// ─── Colecciones a migrar (en orden de dependencia) ───
const COLLECTIONS = [
  // Sin dependencias
  { firestore: 'users', mongo: 'users' },
  { firestore: 'organizations', mongo: 'organizations' },
  { firestore: 'branches', mongo: 'branches' },
  { firestore: 'branchSettings', mongo: 'branchSettings' },
  { firestore: 'userBranches', mongo: 'userBranches' },
  { firestore: 'categories', mongo: 'categories' },
  { firestore: 'suppliers', mongo: 'suppliers' },
  { firestore: 'tables', mongo: 'tables' },
  { firestore: 'customers', mongo: 'customers' },
  { firestore: 'employees', mongo: 'employees' },

  // Con dependencias
  { firestore: 'products', mongo: 'products' },
  { firestore: 'formulaItems', mongo: 'formulaItems' },
  { firestore: 'orders', mongo: 'orders' },
  { firestore: 'payments', mongo: 'payments' },
  { firestore: 'pagoMoviles', mongo: 'pagoMoviles' },
  { firestore: 'invoices', mongo: 'invoices' },
  { firestore: 'accountReceivables', mongo: 'accountReceivables' },
  { firestore: 'paymentReports', mongo: 'paymentReports' },
  { firestore: 'tips', mongo: 'tips' },
  { firestore: 'liquidaciones-mesonero', mongo: 'liquidaciones-mesonero' },
  { firestore: 'pagos-comision', mongo: 'pagos-comision' },
  { firestore: 'attendances', mongo: 'attendances' },
  { firestore: 'payrolls', mongo: 'payrolls' },
  { firestore: 'budgets', mongo: 'budgets' },
  { firestore: 'purchaseOrders', mongo: 'purchaseOrders' },
  { firestore: 'inventoryEntries', mongo: 'inventoryEntries' },
  { firestore: 'merchandiseReceipts', mongo: 'merchandiseReceipts' },
  { firestore: 'almacen-general', mongo: 'almacen-general' },
  { firestore: 'almacen-diario', mongo: 'almacen-diario' },
  { firestore: 'plantillas-stock', mongo: 'plantillas-stock' },
  { firestore: 'printLogs', mongo: 'printLogs' },
  { firestore: 'print_queue', mongo: 'print_queue' },
];

// ─── Firestore REST API helpers ───

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

/**
 * Convierte un valor de Firestore REST API a valor nativo de JavaScript.
 * Preserva TODOS los tipos sin pérdida.
 */
function convertFirestoreValue(value) {
  if (value === null || value === undefined) return null;

  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('geoPointValue' in value) return value.geoPointValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('referenceValue' in value) return value.referenceValue;

  if ('mapValue' in value) {
    const result = {};
    const fields = value.mapValue.fields || {};
    for (const [key, val] of Object.entries(fields)) {
      result[key] = convertFirestoreValue(val);
    }
    return result;
  }

  if ('arrayValue' in value) {
    const values = value.arrayValue.values || [];
    return values.map((v) => convertFirestoreValue(v));
  }

  // Fallback: devolver tal cual
  return value;
}

/**
 * Convierte un documento Firestore REST API a un objeto JavaScript plano.
 * Extrae el ID del path del documento.
 */
function convertDocument(doc) {
  const fields = doc.fields || {};
  const result = {};

  // Extraer ID del path: projects/.../documents/collection/DOCUMENT_ID
  const pathParts = doc.name.split('/');
  const docId = pathParts[pathParts.length - 1];

  for (const [key, value] of Object.entries(fields)) {
    result[key] = convertFirestoreValue(value);
  }

  // Preservar timestamps del documento
  if (doc.createTime) result._firestoreCreatedAt = new Date(doc.createTime);
  if (doc.updateTime) result._firestoreUpdatedAt = new Date(doc.updateTime);

  return { id: docId, data: result };
}

/**
 * Obtiene TODOS los documentos de una colección de Firestore usando paginación.
 */
async function getAllDocuments(collectionName) {
  const allDocs = [];
  let pageToken = null;
  let page = 0;

  do {
    const url = new URL(`${FIRESTORE_BASE}/${collectionName}`);
    url.searchParams.set('pageSize', '300');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString());

    if (!res.ok) {
      const errorText = await res.text();
      if (res.status === 404) {
        console.log(`  ⚠ Colección "${collectionName}" no encontrada (puede estar vacía)`);
        return [];
      }
      throw new Error(`Firestore error ${res.status}: ${errorText}`);
    }

    const json = await res.json();
    const documents = json.documents || [];

    for (const doc of documents) {
      const { id, data } = convertDocument(doc);
      allDocs.push({ _id: id, ...data });
    }

    pageToken = json.nextPageToken || null;
    page++;

    if (documents.length > 0) {
      process.stdout.write(`  📄 Página ${page}: ${allDocs.length} documentos\r`);
    }
  } while (pageToken);

  return allDocs;
}

// ─── Migración ───

async function migrateCollection(mongoDb, firestoreCollection, mongoCollection) {
  console.log(`\n🔄 Migrando: ${firestoreCollection} → ${mongoCollection}`);

  // 1. Obtener todos los documentos de Firestore
  const docs = await getAllDocuments(firestoreCollection);

  if (docs.length === 0) {
    console.log(`  ⏭ Sin documentos, saltando`);
    return { collection: firestoreCollection, firestore: 0, mongo: 0, status: 'empty' };
  }

  // 2. Insertar en MongoDB (upsert para ser idempotente)
  const collection = mongoDb.collection(mongoCollection);

  let inserted = 0;
  let updated = 0;
  const batchSize = 500;

  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = docs.slice(i, i + batchSize);
    const operations = batch.map((doc) => ({
      replaceOne: {
        filter: { _id: doc._id },
        replacement: doc,
        upsert: true,
      },
    }));

    const result = await collection.bulkWrite(operations, { ordered: false });
    inserted += result.upsertedCount;
    updated += result.modifiedCount;
  }

  // 3. Validar conteo
  const mongoCount = await collection.countDocuments();

  const status = docs.length === mongoCount ? '✅ OK' : '⚠️ MISMATCH';
  console.log(
    `  ${status} | Firestore: ${docs.length} | MongoDB: ${mongoCount} | Insertados: ${inserted} | Actualizados: ${updated}`,
  );

  return {
    collection: firestoreCollection,
    firestore: docs.length,
    mongo: mongoCount,
    inserted,
    updated,
    status: docs.length === mongoCount ? 'ok' : 'mismatch',
  };
}

async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('   MIGRACIÓN FIRESTORE → MONGODB');
  console.log('   Copia fiel sin pérdida de datos');
  console.log('═══════════════════════════════════════════════════');
  console.log(`Firebase Project: ${FIREBASE_PROJECT_ID}`);
  console.log(`MongoDB URI: ${MONGODB_URI}`);
  console.log(`Colecciones: ${COLLECTIONS.length}`);
  console.log('═══════════════════════════════════════════════════\n');

  if (!FIREBASE_PROJECT_ID) {
    console.error('❌ NEXT_PUBLIC_FIREBASE_PROJECT_ID no configurado en .env.local');
    process.exit(1);
  }

  // Conectar a MongoDB
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  console.log('✅ Conectado a MongoDB\n');

  const db = client.db();
  const results = [];
  const startTime = Date.now();

  // Migrar cada colección
  for (const { firestore, mongo } of COLLECTIONS) {
    try {
      const result = await migrateCollection(db, firestore, mongo);
      results.push(result);
    } catch (error) {
      console.error(`  ❌ Error migrando ${firestore}: ${error.message}`);
      results.push({
        collection: firestore,
        firestore: '?',
        mongo: '?',
        status: 'error',
        error: error.message,
      });
    }
  }

  // Resumen
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log('\n═══════════════════════════════════════════════════');
  console.log('   RESUMEN DE MIGRACIÓN');
  console.log('═══════════════════════════════════════════════════');

  let totalFirestore = 0;
  let totalMongo = 0;
  let errors = 0;

  for (const r of results) {
    const icon = r.status === 'ok' ? '✅' : r.status === 'empty' ? '⏭' : '❌';
    console.log(
      `  ${icon} ${r.collection.padEnd(25)} Firestore: ${String(r.firestore).padStart(6)} | MongoDB: ${String(r.mongo).padStart(6)}`,
    );
    if (typeof r.firestore === 'number') totalFirestore += r.firestore;
    if (typeof r.mongo === 'number') totalMongo += r.mongo;
    if (r.status === 'error' || r.status === 'mismatch') errors++;
  }

  console.log('───────────────────────────────────────────────────');
  console.log(`  TOTAL: Firestore: ${totalFirestore} | MongoDB: ${totalMongo}`);
  console.log(`  Tiempo: ${elapsed}s`);
  console.log(`  Errores: ${errors}`);

  if (errors > 0) {
    console.log('\n⚠️  Hay errores. Revisa los detalles arriba.');
  } else {
    console.log('\n✅  Migración completada exitosamente. Copia fiel de todos los datos.');
  }

  console.log('═══════════════════════════════════════════════════\n');

  await client.close();
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});
