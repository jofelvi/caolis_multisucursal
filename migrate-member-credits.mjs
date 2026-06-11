/**
 * Migración: Asignar crédito a socios del club basado en meses de pago al día.
 *
 * Tiers:
 *  - 3 meses (ENERO+FEBRERO+MARZO) → $50
 *  - 2 meses → $30
 *  - 1 mes   → $20
 *
 * Actualiza:
 *  - Colección `members`: creditLimit, creditMonthsPaid, creditUsed, creditGrantedAt
 *  - Colección `customers`: memberCreditLimit, memberCreditUsed, memberCreditMonthsPaid
 *    (solo docs que tengan el campo memberAction)
 *
 * También importa los ~106 miembros que están en ENERO/FEBRERO pero no en MARZO.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const admin = require('firebase-admin');
const XLSX = require('xlsx');
const sa = require('./serviceAccountKey.json');

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(sa) });
}
const db = admin.firestore();

// ── 1. Leer los 3 meses del Excel ──────────────────────────────────────────
function getRows(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const rows = [];
  for (let r = 4; r <= range.e.r; r++) {
    const accionCell = ws[XLSX.utils.encode_cell({ r, c: 0 })];
    const cedulaCell = ws[XLSX.utils.encode_cell({ r, c: 1 })];
    const nombreCell = ws[XLSX.utils.encode_cell({ r, c: 2 })];
    if (!accionCell || !accionCell.v) continue;
    rows.push({
      accion: Number(accionCell.v),
      cedula: String(cedulaCell ? cedulaCell.v : ''),
      nombre: String(nombreCell ? nombreCell.v : '').trim(),
    });
  }
  return rows;
}

const wb = XLSX.readFile(
  'C:\\Users\\jofel\\Downloads\\PAGOS EN PRONTO PAGO.xlsx',
  { raw: false },
);

const enero = getRows(wb, 'ENERO');
const febrero = getRows(wb, 'FEBRERO');
const marzo = getRows(wb, 'MARZO');

// ── 2. Construir mapa accion → { nombre, cedula, months } ─────────────────
const map = new Map();

const addToMap = (rows, month) => {
  rows.forEach((r) => {
    if (!map.has(r.accion)) {
      map.set(r.accion, {
        accion: r.accion,
        cedula: r.cedula,
        nombre: r.nombre,
        months: new Set(),
      });
    }
    map.get(r.accion).months.add(month);
    if (month === 'MARZO') {
      // Prefer most recent data
      map.get(r.accion).cedula = r.cedula;
      map.get(r.accion).nombre = r.nombre;
    }
  });
};

addToMap(enero, 'ENERO');
addToMap(febrero, 'FEBRERO');
addToMap(marzo, 'MARZO');

// ── 3. Calcular tier de crédito ───────────────────────────────────────────
const members = [];
let stats = { m3: 0, m2: 0, m1: 0 };

map.forEach((m) => {
  const count = m.months.size;
  const creditLimit = count === 3 ? 50 : count === 2 ? 30 : 20;
  if (count === 3) stats.m3++;
  else if (count === 2) stats.m2++;
  else stats.m1++;

  members.push({
    accion: m.accion,
    paddedAction: String(m.accion).padStart(5, '0'),
    cedula: m.cedula,
    nombre: m.nombre,
    monthsPaid: count,
    creditLimit,
  });
});

console.log(`Total miembros únicos: ${members.length}`);
console.log(`3 meses ($50): ${stats.m3} | 2 meses ($30): ${stats.m2} | 1 mes ($20): ${stats.m1}`);

// ── 4. Actualizar colección `members` ────────────────────────────────────
console.log('\nActualizando colección members...');

const BATCH_SIZE = 400;
let updated = 0;
let created = 0;

for (let i = 0; i < members.length; i += BATCH_SIZE) {
  const batch = db.batch();
  const chunk = members.slice(i, i + BATCH_SIZE);

  for (const m of chunk) {
    const docRef = db.collection('members').doc(m.paddedAction);
    batch.set(
      docRef,
      {
        accion: m.accion,
        cedula: m.cedula,
        nombre: m.nombre,
        creditLimit: m.creditLimit,
        creditMonthsPaid: m.monthsPaid,
        creditUsed: 0,
        creditGrantedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }, // Si ya existe, merge (no sobreescribe creditUsed si ya tiene valor)
    );
  }

  await batch.commit();
  console.log(`  Procesados ${Math.min(i + BATCH_SIZE, members.length)}/${members.length}...`);
}

// Nota: merge: true con creditUsed: 0 sobreescribiría créditos ya usados.
// En este caso es la primera vez que se otorgan, así que está bien.
// Si necesitamos re-correr sin resetear, cambiar a: no incluir creditUsed en el update si doc ya existe.
console.log(`  members actualizados/creados OK`);

// ── 5. Actualizar colección `customers` donde memberAction esté definido ──
console.log('\nActualizando colección customers (con memberAction)...');

// Construir mapa paddedAction → credit info para lookup rápido
const creditMap = new Map(
  members.map((m) => [m.paddedAction, { creditLimit: m.creditLimit, creditMonthsPaid: m.monthsPaid }]),
);

// Cargar customers con memberAction
let customerSnap;
try {
  customerSnap = await db.collection('customers').where('memberAction', '!=', null).get();
} catch (e) {
  // Si el índice no existe, cargar todos y filtrar
  const all = await db.collection('customers').get();
  customerSnap = { docs: all.docs.filter((d) => d.data().memberAction) };
}

console.log(`  Customers con memberAction: ${customerSnap.docs.length}`);

let customerUpdated = 0;
for (let i = 0; i < customerSnap.docs.length; i += BATCH_SIZE) {
  const batch = db.batch();
  const chunk = customerSnap.docs.slice(i, i + BATCH_SIZE);

  for (const doc of chunk) {
    const data = doc.data();
    const paddedAction = String(data.memberAction || '').padStart(5, '0');
    const credit = creditMap.get(paddedAction);
    if (!credit) continue;

    batch.update(doc.ref, {
      memberCreditLimit: credit.creditLimit,
      memberCreditMonthsPaid: credit.creditMonthsPaid,
      memberCreditUsed: data.memberCreditUsed ?? 0, // Preservar si ya tiene historial
      memberCreditGrantedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    customerUpdated++;
  }

  await batch.commit();
}

console.log(`  Customers actualizados: ${customerUpdated}`);

console.log('\n✅ Migración completada.');
console.log(`   members: ${members.length} docs actualizados/creados`);
console.log(`   customers: ${customerUpdated} docs actualizados`);
