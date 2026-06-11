#!/usr/bin/env node
// Sincroniza orders + payments + pagoMoviles + accountReceivables + tables de Firebase a Mongo
// Filtrando por rango de fechas (createdAt). Uso:
//   node scripts/sync-orders-from-firebase.mjs --from=2026-04-14 --to=2026-04-15
//   node scripts/sync-orders-from-firebase.mjs --from=2026-04-14           # trae todo desde esa fecha hasta ahora
//
// Requiere serviceAccountKey.json en la raiz del repo + MONGODB_URI en env (o default mongodb://127.0.0.1:27017/arena).

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [k, v = 'true'] = a.slice(2).split('=');
      return [k, v];
    }),
);

if (!args.from) {
  console.error('Uso: node scripts/sync-orders-from-firebase.mjs --from=YYYY-MM-DD [--to=YYYY-MM-DD]');
  process.exit(1);
}

const FROM = new Date(`${args.from}T00:00:00.000Z`);
const TO = args.to ? new Date(`${args.to}T00:00:00.000Z`) : new Date();
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arena';

const keyPath = resolve(process.cwd(), 'serviceAccountKey.json');
if (!existsSync(keyPath)) {
  console.error(`No se encontró ${keyPath}`);
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
const { default: admin } = await import('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const fdb = admin.firestore();

console.log(`Firebase project: ${serviceAccount.project_id}`);
console.log(`Mongo:            ${MONGO_URI}`);
console.log(`Rango createdAt:  ${FROM.toISOString()}  →  ${TO.toISOString()}`);
console.log('---');

const mongo = new MongoClient(MONGO_URI);
await mongo.connect();
const db = mongo.db();

// Convierte Timestamps de Firestore a Date recursivamente
function convert(v) {
  if (v === null || v === undefined) return v;
  if (v instanceof admin.firestore.Timestamp) return v.toDate();
  if (Array.isArray(v)) return v.map(convert);
  if (typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = convert(val);
    return out;
  }
  return v;
}

async function syncCollection(name, dateField = 'createdAt') {
  console.log(`\n🔄 ${name} (filtrando por ${dateField})`);
  const snap = await fdb
    .collection(name)
    .where(dateField, '>=', FROM)
    .where(dateField, '<', TO)
    .get();

  console.log(`  Firestore: ${snap.size} documentos`);
  if (snap.empty) return { count: 0, inserted: 0, skipped: 0 };

  const coll = db.collection(name);
  const ids = [];
  snap.forEach((doc) => ids.push(doc.id));

  // INSERT-ONLY: ver cuales ya existen en Mongo para preservar campos del VPS
  const existing = await coll.find({ _id: { $in: ids } }, { projection: { _id: 1 } }).toArray();
  const existingIds = new Set(existing.map((d) => d._id));

  const ops = [];
  snap.forEach((doc) => {
    if (existingIds.has(doc.id)) return; // skip: preserva data Mongo
    const data = convert(doc.data());
    data._firestoreSyncedAt = new Date();
    ops.push({ insertOne: { document: { _id: doc.id, ...data } } });
  });

  if (ops.length === 0) {
    console.log(`  Mongo: 0 nuevos (${existingIds.size} ya existian, se preservan)`);
    return { count: snap.size, inserted: 0, skipped: existingIds.size };
  }

  const res = await coll.bulkWrite(ops, { ordered: false });
  console.log(`  Mongo: INSERT=${res.insertedCount}  preservados=${existingIds.size}`);
  return { count: snap.size, inserted: res.insertedCount, skipped: existingIds.size };
}

// Tambien sincroniza tables (estado puede haber cambiado) y accountReceivables del rango
async function syncByFieldIn(name, field, ids) {
  if (ids.length === 0) {
    console.log(`\n🔄 ${name}: sin ids, skip`);
    return { count: 0 };
  }
  console.log(`\n🔄 ${name} (${field} IN ${ids.length} ids)`);
  // Firestore 'in' max 30 por query — particionar
  const chunks = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const coll = db.collection(name);
  let total = 0;
  let upserted = 0;
  let modified = 0;
  let inserted = 0;
  let skipped = 0;
  for (const chunk of chunks) {
    const snap = await fdb.collection(name).where(field, 'in', chunk).get();
    total += snap.size;
    if (snap.empty) continue;
    const ids = [];
    snap.forEach((doc) => ids.push(doc.id));
    const existing = await coll.find({ _id: { $in: ids } }, { projection: { _id: 1 } }).toArray();
    const existingIds = new Set(existing.map((d) => d._id));
    const ops = [];
    snap.forEach((doc) => {
      if (existingIds.has(doc.id)) return;
      const data = convert(doc.data());
      data._firestoreSyncedAt = new Date();
      ops.push({ insertOne: { document: { _id: doc.id, ...data } } });
    });
    skipped += existingIds.size;
    if (ops.length === 0) continue;
    const res = await coll.bulkWrite(ops, { ordered: false });
    inserted += res.insertedCount;
  }
  console.log(`  Firestore: ${total}  →  INSERT=${inserted}  preservados=${skipped}`);
  return { count: total, inserted, skipped };
}

try {
  // 1) Orders del rango
  const ordersResult = await syncCollection('orders', 'createdAt');

  // 2) Recolectar orderIds del rango para traer pagos/ARs relacionados
  const orderIds = [];
  const ordersSnap = await fdb
    .collection('orders')
    .where('createdAt', '>=', FROM)
    .where('createdAt', '<', TO)
    .get();
  ordersSnap.forEach((doc) => orderIds.push(doc.id));

  // 3) Payments que referencian esas orders
  await syncByFieldIn('payments', 'orderId', orderIds);

  // 4) pagoMoviles que referencian esas orders
  await syncByFieldIn('pagoMoviles', 'orderId', orderIds);

  // 5) accountReceivables del rango
  await syncCollection('accountReceivables', 'createdAt');

  // 6) invoices del rango
  await syncCollection('invoices', 'createdAt');

  // Nota: NO tocamos tables porque su estado actual lo maneja el backend (evita regresiones VPS)

  console.log('\n---');
  console.log(`✅ Sync completo. Orders del rango: ${ordersResult.count}`);
} catch (e) {
  console.error('ERROR:', e);
  process.exitCode = 1;
} finally {
  await mongo.close();
}
