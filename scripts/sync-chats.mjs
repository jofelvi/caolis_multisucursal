#!/usr/bin/env node
// Migra chats de Firestore a Mongo (INSERT-ONLY).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';

const keyPath = resolve(process.cwd(), 'serviceAccountKey.json');
const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
const { default: admin } = await import('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const fdb = admin.firestore();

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

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arena';
const mongo = new MongoClient(MONGO_URI);
await mongo.connect();
const db = mongo.db();

try {
  const snap = await fdb.collection('chats').get();
  console.log(`chats Firestore: ${snap.size}`);
  if (snap.empty) {
    console.log('Nada que migrar');
  } else {
    const coll = db.collection('chats');
    const ids = [];
    snap.forEach((d) => ids.push(d.id));

    const existing = await coll.find({ _id: { $in: ids } }, { projection: { _id: 1 } }).toArray();
    const existSet = new Set(existing.map((d) => d._id));

    const ops = [];
    snap.forEach((d) => {
      if (existSet.has(d.id)) return;
      const data = convert(d.data());
      data._firestoreSyncedAt = new Date();
      ops.push({ insertOne: { document: { _id: d.id, ...data } } });
    });

    if (ops.length === 0) {
      console.log(`INSERT=0 (preservados=${existSet.size})`);
    } else {
      const res = await coll.bulkWrite(ops, { ordered: false });
      console.log(`INSERT=${res.insertedCount} preservados=${existSet.size}`);
    }
  }
} finally {
  await mongo.close();
}
