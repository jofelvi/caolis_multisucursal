/**
 * migrate-arena-to-caolis.mjs
 *
 * Copia todos los documentos de la DB "arena" a la DB "caolis",
 * agregando storeId: "arena" a cada documento.
 *
 * Uso en el VPS:
 *   node scripts/migration/migrate-arena-to-caolis.mjs
 *
 * Requiere: MongoDB corriendo en localhost:27017
 */

import { MongoClient } from 'mongodb';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const SOURCE_DB = 'arena';
const TARGET_DB = 'caolis';
const STORE_ID = 'arena';

const COLLECTIONS = [
  'orders',
  'products',
  'categories',
  'tables',
  'customers',
  'employees',
  'invoices',
  'payments',
  'accountReceivables',
  'attendances',
  'suppliers',
  'purchaseOrders',
  'payrolls',
  'budgets',
  'tips',
  'print_queue',
  'printLogs',
  'cash_register_sessions',
  'cash_register_events',
  'pago-movil',
  'almacen-general',
  'almacen-diario',
  'kitchen-sessions',
  'chats',
  'whatsapp-logs',
  'payment-reports',
  'client-logs',
  'users',
];

async function migrate() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  console.log(`Conectado a MongoDB. Migrando ${SOURCE_DB} → ${TARGET_DB} (storeId: "${STORE_ID}")`);

  const sourceDb = client.db(SOURCE_DB);
  const targetDb = client.db(TARGET_DB);

  // Crear store inicial en la coleccion "stores" de caolis
  await targetDb.collection('stores').updateOne(
    { storeId: STORE_ID },
    {
      $setOnInsert: {
        storeId: STORE_ID,
        name: 'Arena Restobar',
        legalName: 'Arena Restobar, C.A.',
        rif: 'J-41538123-0',
        address: 'Centro Hispano, Maracay',
        phone: '0412-364-1869',
        pagoMovilPhone: '04128846470',
        pagoMovilCedula: 'V15368363',
        pagoMovilBank: 'BNC-0191',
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
  console.log('✅ Store "arena" creado/verificado en colección stores');

  let totalDocs = 0;
  let totalErrors = 0;

  for (const collName of COLLECTIONS) {
    const sourceColl = sourceDb.collection(collName);
    const targetColl = targetDb.collection(collName);

    const count = await sourceColl.countDocuments();
    if (count === 0) {
      console.log(`  [${collName}] vacía, saltando`);
      continue;
    }

    console.log(`  [${collName}] migrando ${count} documentos...`);
    let migrated = 0;
    let errors = 0;

    const cursor = sourceColl.find({});
    const BATCH = 500;
    let batch = [];

    for await (const doc of cursor) {
      // Agregar storeId si no existe ya
      if (!doc.storeId) doc.storeId = STORE_ID;

      batch.push({
        replaceOne: {
          filter: { _id: doc._id },
          replacement: doc,
          upsert: true,
        },
      });

      if (batch.length >= BATCH) {
        try {
          const result = await targetColl.bulkWrite(batch, { ordered: false });
          migrated += result.upsertedCount + result.modifiedCount;
        } catch (e) {
          errors++;
          console.error(`    Error en batch: ${e.message}`);
        }
        batch = [];
      }
    }

    // Procesar último batch
    if (batch.length > 0) {
      try {
        const result = await targetColl.bulkWrite(batch, { ordered: false });
        migrated += result.upsertedCount + result.modifiedCount;
      } catch (e) {
        errors++;
        console.error(`    Error en último batch: ${e.message}`);
      }
    }

    totalDocs += migrated;
    totalErrors += errors;
    console.log(`  [${collName}] ✅ ${migrated}/${count} documentos migrados${errors > 0 ? ` (${errors} errores)` : ''}`);
  }

  await client.close();
  console.log(`\n=== Migración completada ===`);
  console.log(`Total documentos migrados: ${totalDocs}`);
  if (totalErrors > 0) console.log(`Errores: ${totalErrors} (revisar logs arriba)`);
  console.log(`DB destino: mongodb://127.0.0.1:27017/${TARGET_DB}`);
}

migrate().catch((e) => {
  console.error('Error fatal:', e);
  process.exit(1);
});
