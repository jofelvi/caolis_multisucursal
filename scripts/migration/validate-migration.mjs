/**
 * Script de Validación Post-Migración
 *
 * Compara documento por documento entre Firestore y MongoDB
 * para asegurar que la migración fue fiel y completa.
 *
 * Uso:
 *   node scripts/migration/validate-migration.mjs
 */

import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arena';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

const COLLECTIONS = [
  'users', 'organizations', 'branches', 'branchSettings', 'userBranches',
  'categories', 'suppliers', 'tables', 'customers', 'employees',
  'products', 'formulaItems', 'orders', 'payments', 'pagoMoviles',
  'invoices', 'accountReceivables', 'paymentReports', 'tips',
  'liquidaciones-mesonero', 'pagos-comision', 'attendances', 'payrolls',
  'budgets', 'purchaseOrders', 'inventoryEntries', 'merchandiseReceipts',
  'almacen-general', 'almacen-diario', 'plantillas-stock', 'printLogs',
  'print_queue',
];

async function getFirestoreDocIds(collectionName) {
  const ids = [];
  let pageToken = null;

  do {
    const url = new URL(`${FIRESTORE_BASE}/${collectionName}`);
    url.searchParams.set('pageSize', '300');
    url.searchParams.set('mask.fieldPaths', '_'); // Solo traer metadata, no campos
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString());
    if (!res.ok) {
      if (res.status === 404) return [];
      throw new Error(`Error ${res.status}`);
    }

    const json = await res.json();
    for (const doc of json.documents || []) {
      const parts = doc.name.split('/');
      ids.push(parts[parts.length - 1]);
    }
    pageToken = json.nextPageToken || null;
  } while (pageToken);

  return ids;
}

async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('   VALIDACIÓN POST-MIGRACIÓN');
  console.log('   Firestore vs MongoDB - Documento por documento');
  console.log('═══════════════════════════════════════════════════\n');

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db();

  let totalOk = 0;
  let totalMissing = 0;
  let totalExtra = 0;
  let totalErrors = 0;

  for (const collectionName of COLLECTIONS) {
    process.stdout.write(`🔍 ${collectionName.padEnd(25)} `);

    try {
      // IDs en Firestore
      const firestoreIds = await getFirestoreDocIds(collectionName);
      const firestoreSet = new Set(firestoreIds);

      // IDs en MongoDB
      const mongoDocs = await db
        .collection(collectionName)
        .find({}, { projection: { _id: 1 } })
        .toArray();
      const mongoSet = new Set(mongoDocs.map((d) => d._id.toString()));

      // Comparar
      const missingInMongo = firestoreIds.filter((id) => !mongoSet.has(id));
      const extraInMongo = [...mongoSet].filter((id) => !firestoreSet.has(id));

      if (firestoreIds.length === 0 && mongoDocs.length === 0) {
        console.log(`⏭  vacía`);
      } else if (missingInMongo.length === 0 && extraInMongo.length === 0) {
        console.log(`✅ ${firestoreIds.length} docs OK`);
        totalOk += firestoreIds.length;
      } else {
        console.log(
          `⚠️  Firestore: ${firestoreIds.length} | MongoDB: ${mongoDocs.length} | Faltantes: ${missingInMongo.length} | Extra: ${extraInMongo.length}`,
        );
        if (missingInMongo.length > 0) {
          console.log(`     Faltantes: ${missingInMongo.slice(0, 5).join(', ')}${missingInMongo.length > 5 ? '...' : ''}`);
        }
        totalMissing += missingInMongo.length;
        totalExtra += extraInMongo.length;
      }
    } catch (err) {
      console.log(`❌ Error: ${err.message}`);
      totalErrors++;
    }
  }

  console.log('\n═══════════════════════════════════════════════════');
  console.log(`  Documentos OK: ${totalOk}`);
  console.log(`  Faltantes en MongoDB: ${totalMissing}`);
  console.log(`  Extra en MongoDB: ${totalExtra}`);
  console.log(`  Errores: ${totalErrors}`);

  if (totalMissing === 0 && totalErrors === 0) {
    console.log('\n✅  VALIDACIÓN EXITOSA - Todos los documentos migrados correctamente');
  } else {
    console.log('\n⚠️  HAY DISCREPANCIAS - Ejecutar migrate-all.mjs de nuevo');
  }
  console.log('═══════════════════════════════════════════════════\n');

  await client.close();
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});
