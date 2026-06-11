#!/usr/bin/env node
// Optimiza TODAS las imagenes de Firebase Storage in-place:
//   1) descarga bytes originales
//   2) resize max 1600px lado largo (manteniendo aspect ratio)
//   3) convierte a WebP quality 82 (efectivo para fotos)
//   4) sobreescribe mismo path con bytes WebP + contentType + cache-control 1 año
//
// La URL de Firebase NO cambia (mismo path). Los navegadores renderizan por MIME.
// Si una imagen ya es WebP pequena (<50KB) y tiene cache-control correcto, se skipea.
//
// Uso:
//   node scripts/optimize-firebase-images.mjs                    # dry-run
//   node scripts/optimize-firebase-images.mjs --apply            # aplicar
//   node scripts/optimize-firebase-images.mjs --apply --limit=20 # test con pocos

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const APPLY = process.argv.includes('--apply');
const limitArg = process.argv.find((a) => a.startsWith('--limit='));
const LIMIT = limitArg ? Number(limitArg.split('=')[1]) : Infinity;

const CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MAX_DIM = 1600;
const WEBP_QUALITY = 82;
const SKIP_IF_WEBP_UNDER_BYTES = 50_000;

const keyPath = resolve(process.cwd(), 'serviceAccountKey.json');
if (!existsSync(keyPath)) {
  console.error(`No se encontró ${keyPath}`);
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
const [{ default: admin }, sharp] = await Promise.all([
  import('firebase-admin'),
  import('sharp').then((m) => m.default),
]);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket: 'arenarestobar-76011.firebasestorage.app',
});

const bucket = admin.storage().bucket();
console.log(`Bucket: ${bucket.name}`);
console.log(`Mode:   ${APPLY ? 'APPLY' : 'DRY-RUN'}  |  Límite: ${LIMIT === Infinity ? 'todos' : LIMIT}`);
console.log(`Target: WebP q${WEBP_QUALITY}, max ${MAX_DIM}px, cache=${CACHE_CONTROL}`);
console.log('---');

const fmt = (n) => `${(n / 1024).toFixed(0)}KB`;

let total = 0;
let processed = 0;
let savedBytes = 0;
let skipped = 0;
let errors = 0;

async function processFile(file) {
  if (total >= LIMIT) return;
  total++;
  const name = file.name;

  // Omitir directorios "virtuales" (rare)
  if (name.endsWith('/')) return;

  try {
    const [meta] = await file.getMetadata();
    const currentType = meta.contentType ?? '';
    const currentSize = Number(meta.size ?? 0);
    const currentCache = meta.cacheControl ?? '';

    // Solo imagenes
    if (!currentType.startsWith('image/') && !/\.(jpe?g|png|webp|jfif|gif)$/i.test(name)) {
      return;
    }

    const isWebp = currentType === 'image/webp' || /\.webp$/i.test(name);
    const cacheOk = currentCache === CACHE_CONTROL;

    if (isWebp && currentSize < SKIP_IF_WEBP_UNDER_BYTES && cacheOk) {
      skipped++;
      return;
    }

    const [originalBuf] = await file.download();
    const optimized = await sharp(originalBuf, { failOn: 'none' })
      .rotate() // respeta EXIF
      .resize({
        width: MAX_DIM,
        height: MAX_DIM,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();

    const delta = currentSize - optimized.length;
    const pct = currentSize > 0 ? ((delta / currentSize) * 100).toFixed(0) : '0';
    console.log(
      `  [${total}] ${name}  ${fmt(currentSize)} → ${fmt(optimized.length)} (${pct}% ↓)`,
    );

    if (APPLY) {
      await file.save(optimized, {
        metadata: {
          contentType: 'image/webp',
          cacheControl: CACHE_CONTROL,
        },
        resumable: false,
        public: false, // deja ACL igual
      });
      processed++;
      savedBytes += Math.max(0, delta);
    }
  } catch (e) {
    errors++;
    console.error(`  ERROR ${name}: ${e.message}`);
  }
}

let pageToken;
outer: do {
  const [files, query] = await bucket.getFiles({ maxResults: 50, pageToken });
  for (const f of files) {
    await processFile(f);
    if (total >= LIMIT) break outer;
  }
  pageToken = query?.pageToken;
} while (pageToken);

console.log('---');
console.log(`Total scanned:    ${total}`);
console.log(`Skipped (ok):     ${skipped}`);
console.log(`Processed:        ${processed}`);
console.log(`Errors:           ${errors}`);
console.log(`Bytes saved:      ${fmt(savedBytes)} (${(savedBytes / 1024 / 1024).toFixed(2)} MB)`);
if (!APPLY) console.log('Re-run con --apply para aplicar.');
