#!/usr/bin/env node
// Backfill cache-control en TODOS los archivos de Firebase Storage.
// Por defecto pone 'public, max-age=31536000, immutable' (1 año, assets no cambian).
// Uso:
//   node scripts/backfill-firebase-cache-control.mjs            # dry-run
//   node scripts/backfill-firebase-cache-control.mjs --apply    # aplicar cambios
//
// Requiere: serviceAccountKey.json en la raiz del repo.

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const APPLY = process.argv.includes('--apply');
const BATCH_SIZE = 50;
const NEW_CACHE_CONTROL = 'public, max-age=31536000, immutable';

const keyPath = resolve(process.cwd(), 'serviceAccountKey.json');
if (!existsSync(keyPath)) {
  console.error(`No se encontró ${keyPath}`);
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));

const { default: admin } = await import('firebase-admin');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket: 'arenarestobar-76011.firebasestorage.app',
});

const bucket = admin.storage().bucket();

console.log(`Bucket: ${bucket.name}`);
console.log(`Mode:   ${APPLY ? 'APPLY (escribe cambios)' : 'DRY-RUN (solo lista)'}`);
console.log(`Cache:  ${NEW_CACHE_CONTROL}`);
console.log('---');

let total = 0;
let toUpdate = 0;
let updated = 0;
let skipped = 0;
let errors = 0;

async function processBatch(files) {
  const tasks = files.map(async (file) => {
    total++;
    const [meta] = await file.getMetadata();
    const current = meta.cacheControl ?? '(none)';
    const needsUpdate = current !== NEW_CACHE_CONTROL;

    if (!needsUpdate) {
      skipped++;
      return;
    }

    toUpdate++;
    const relPath = file.name;
    console.log(`  [${total}] ${relPath}  ·  was: ${current}`);

    if (APPLY) {
      try {
        await file.setMetadata({ cacheControl: NEW_CACHE_CONTROL });
        updated++;
      } catch (e) {
        errors++;
        console.error(`    ERROR: ${e.message}`);
      }
    }
  });
  await Promise.all(tasks);
}

let pageToken;
do {
  const [files, query] = await bucket.getFiles({
    maxResults: BATCH_SIZE,
    pageToken,
  });
  if (files.length) await processBatch(files);
  pageToken = query?.pageToken;
} while (pageToken);

console.log('---');
console.log(`Total scanned:   ${total}`);
console.log(`Already correct: ${skipped}`);
console.log(`Need update:     ${toUpdate}`);
if (APPLY) {
  console.log(`Updated OK:      ${updated}`);
  console.log(`Errors:          ${errors}`);
} else {
  console.log('Re-run con --apply para aplicar los cambios.');
}
