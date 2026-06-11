#!/usr/bin/env node
// Verifica en Firestore cuantas ordenes tienen comisionPagada:true y las compara
// con Mongo. Si Firebase tiene mas, significa que al migrar no se copio el flag.

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const keyPath = resolve(process.cwd(), 'serviceAccountKey.json');
if (!existsSync(keyPath)) {
  console.error(`No se encontró ${keyPath}`);
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
const { default: admin } = await import('firebase-admin');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

console.log('=== Firestore: orders con waiterId + paymentStatus=paid + serviceCharge>0 ===');
// Trae todas las orders y filtra en memoria (evita indice compuesto)
const snapAll = await db.collection('orders').get();
let totalCandidatas = 0;
let conComisionPagada = 0;
let sinWaiter = 0;
const pagadasList = [];
const pendientesList = [];

let totalOrders = 0;
snapAll.forEach((doc) => {
  totalOrders++;
  const d = doc.data();
  // Filtro en memoria: paid + serviceCharge > 0
  if (d.paymentStatus !== 'paid') return;
  if (!d.serviceCharge || d.serviceCharge <= 0) return;
  if (!d.waiterId) { sinWaiter++; return; }
  totalCandidatas++;
  if (d.comisionPagada === true) {
    conComisionPagada++;
    pagadasList.push({
      id: doc.id,
      waiterId: d.waiterId,
      subtotal: d.subtotal,
      serviceCharge: d.serviceCharge,
      comisionPagadaAt: d.comisionPagadaAt ?? null,
    });
  } else {
    pendientesList.push({
      id: doc.id,
      waiterId: d.waiterId,
      serviceCharge: d.serviceCharge,
    });
  }
});

console.log(`Total orders en Firebase:                    ${totalOrders}`);
console.log(`Total candidatas (paid + serviceCharge>0):    ${totalCandidatas + sinWaiter}`);
console.log(`  con waiterId:                             ${totalCandidatas}`);
console.log(`  sin waiterId (no aplican):                ${sinWaiter}`);
console.log(`  → comisionPagada:true :                   ${conComisionPagada}`);
console.log(`  → pendientes:                             ${pendientesList.length}`);

if (pagadasList.length > 0) {
  console.log('\n=== Primeras 10 ya marcadas como pagadas en Firebase ===');
  for (const p of pagadasList.slice(0, 10)) {
    console.log(`  ${p.id}  waiter=${p.waiterId.slice(0, 12)}  sc=${p.serviceCharge}  pagadaAt=${p.comisionPagadaAt?.toDate?.()?.toISOString() ?? '-'}`);
  }
  console.log(`\nTotal IDs pagadas en Firebase: ${pagadasList.length}`);
}

console.log('\n=== pago_comisiones collection (registros de pago) ===');
try {
  const pagosSnap = await db.collection('pago_comisiones').get();
  console.log(`Total docs pago_comisiones: ${pagosSnap.size}`);
  const perWaiter = {};
  let totalOrderIds = 0;
  pagosSnap.forEach((d) => {
    const data = d.data();
    const w = data.waiterName || data.waiterId;
    if (!perWaiter[w]) perWaiter[w] = { count: 0, orders: 0, monto: 0 };
    perWaiter[w].count++;
    perWaiter[w].orders += (data.orderIds?.length ?? 0);
    perWaiter[w].monto += (data.montoTotal ?? 0);
    totalOrderIds += (data.orderIds?.length ?? 0);
  });
  console.log(`Total orderIds cubiertos en pagos: ${totalOrderIds}`);
  console.log('\nPor mesonero:');
  for (const [w, v] of Object.entries(perWaiter)) {
    console.log(`  ${w}:  ${v.count} pagos  ·  ${v.orders} ordenes  ·  $${v.monto.toFixed(2)}`);
  }
} catch (e) {
  console.log(`(no existe coleccion pago_comisiones o no accesible: ${e.message})`);
}

// Exportar IDs pagadas a archivo para futura sync con Mongo
if (pagadasList.length > 0) {
  const out = resolve(process.cwd(), 'scripts/comisiones-pagadas-firebase.json');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(out, JSON.stringify(pagadasList.map((p) => p.id), null, 2));
  console.log(`\nIDs exportados a: ${out}`);
}
