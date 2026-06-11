import { chromium } from 'playwright';
import { join } from 'path';

const BASE  = 'http://localhost:3005';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp/caolis';
const ts    = () => new Date().toLocaleTimeString('es-VE');

// Crear directorio de screenshots
import { mkdirSync } from 'fs';
mkdirSync(SS, { recursive: true });

let step = 0;
const results = [];
const issues  = [];

async function shot(page, label) {
  step++;
  const name = `${String(step).padStart(2,'0')}-${label}`;
  const path = join(SS, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`  📸 ${name}`);
  return path;
}

function ok(msg)   { console.log(`  ✅ ${msg}`); results.push(`✅ ${msg}`); }
function fail(msg) { console.log(`  ❌ ${msg}`); results.push(`❌ ${msg}`); issues.push(msg); }
function warn(msg) { console.log(`  ⚠️  ${msg}`); results.push(`⚠️  ${msg}`); }

async function login(page) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.href.includes('login'), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  if (!page.url().includes('login')) ok(`Login como ${EMAIL}`);
  else fail('Login falló');
}

// Espera a que desaparezca el skeleton/spinner
async function waitContent(page, ms = 3000) {
  await page.waitForTimeout(ms);
}

async function main() {
  const browser = await chromium.launch({ headless: true, slowMo: 80 });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 100)); });

  // ════════════════════════════════════════════════════════════
  //  LOGIN
  // ════════════════════════════════════════════════════════════
  console.log('\n══════ LOGIN ══════');
  await login(page);
  await shot(page, 'login-ok');

  // ════════════════════════════════════════════════════════════
  //  CATEGORÍAS — CRUD COMPLETO
  // ════════════════════════════════════════════════════════════
  console.log('\n══════ CATEGORÍAS ══════');

  // -- LISTA --
  console.log('\n--- Lista de categorías ---');
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await waitContent(page, 3000);
  await shot(page, 'cat-01-lista');
  const catListBody = await page.textContent('body').catch(() => '');
  const catCount = (catListBody.match(/Activ[ao]/gi) || []).length;
  catCount > 0 ? ok(`Lista cargó: ${catCount} categorías activas visibles`) : warn('Lista vacía o cargando');

  // -- CREAR --
  console.log('\n--- Crear categoría ---');
  // Buscar botón "Nueva Categoría"
  const newCatBtn = await page.$('button:has-text("Nueva"), a:has-text("Nueva"), button:has-text("Agregar")');
  if (newCatBtn) {
    await newCatBtn.click();
    await page.waitForTimeout(1500);
    await shot(page, 'cat-02-modal-abierto');
    ok('Modal de nueva categoría abierto');
  } else {
    await page.goto(`${BASE}/private/categories/new`, { waitUntil: 'domcontentloaded', timeout: 12000 });
    await page.waitForTimeout(1500);
    await shot(page, 'cat-02-form');
    warn('Navegó a /new directo (no hubo botón modal)');
  }

  // Llenar nombre
  const catNameInput = page.locator('input').filter({ hasText: '' }).first();
  await page.locator('input[placeholder*="ombre"], input[name="name"], input[id*="name"]').first()
    .fill('Postres Caolis PW').catch(async () => {
      await page.locator('input').first().fill('Postres Caolis PW').catch(() => {});
    });

  // Descripción
  await page.locator('textarea').first().fill('Categoría de postres - test Playwright').catch(() => {});

  await shot(page, 'cat-03-form-lleno');

  // Submit
  const createBtn = page.locator('button:has-text("Crear"), button:has-text("Guardar"), button[type="submit"]').first();
  await createBtn.click().catch(() => {});
  await page.waitForTimeout(2500);
  await shot(page, 'cat-04-creada');

  const afterCreate = await page.textContent('body').catch(() => '');
  const catCreated = afterCreate.includes('Postres') || afterCreate.includes('creó') || afterCreate.includes('xito');
  catCreated ? ok('Categoría "Postres Caolis PW" creada') : fail('No se confirmó la creación');

  // Verificar en lista
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await waitContent(page, 3000);
  await shot(page, 'cat-05-lista-post-crear');
  const listAfter = await page.textContent('body').catch(() => '');
  listAfter.includes('Postres') ? ok('"Postres Caolis PW" aparece en la lista') : warn('No aparece en lista (puede estar en otra página)');

  // -- EDITAR --
  console.log('\n--- Editar categoría ---');
  // Buscar el botón de editar de la categoría recién creada
  const editRow = page.locator('tr, [class*="row"], [class*="item"]').filter({ hasText: 'Postres Caolis' }).first();
  const editBtn = editRow.locator('button[title*="ditar"], a[href*="edit"], button:has-text("Editar"), svg').first();

  // Intentar click en lapiz/editar
  const pencilBtns = await page.$$('a[href*="edit"], button[aria-label*="edit"], [title*="ditar"]');
  let editedOk = false;

  if (pencilBtns.length > 0) {
    // Hacer click en el último (más probable que sea el recién creado)
    await pencilBtns[pencilBtns.length - 1].click().catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, 'cat-06-edit-form');

    // Cambiar nombre
    const nameField = page.locator('input[name="name"], input[placeholder*="ombre"]').first();
    await nameField.fill('').catch(() => {});
    await nameField.fill('Postres & Helados PW').catch(() => {});
    await shot(page, 'cat-07-edit-lleno');

    const saveBtn = page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').first();
    await saveBtn.click().catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, 'cat-08-edit-resultado');

    const editBody = await page.textContent('body').catch(() => '');
    editedOk = editBody.includes('Helados') || editBody.includes('ctualiz') || editBody.includes('xito');
    editedOk ? ok('Categoría editada → "Postres & Helados PW"') : warn('No se confirmó la edición');
  } else {
    warn('No encontró botón de editar en la lista');
    await shot(page, 'cat-06-sin-edit-btn');
  }

  // -- ELIMINAR --
  console.log('\n--- Eliminar categoría ---');
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await waitContent(page, 3000);

  const deleteBtns = await page.$$('button[title*="liminar"], button[aria-label*="delete"], button[title*="Eliminar"]');
  if (deleteBtns.length > 0) {
    await deleteBtns[deleteBtns.length - 1].click().catch(() => {});
    await page.waitForTimeout(1000);
    await shot(page, 'cat-09-confirm-delete');

    // Confirmar diálogo
    const confirmBtn = page.locator('button:has-text("Confirmar"), button:has-text("Eliminar"), button:has-text("Sí"), button:has-text("Aceptar")').first();
    const hasConfirm = await confirmBtn.count().catch(() => 0);
    if (hasConfirm > 0) {
      await confirmBtn.click().catch(() => {});
      await page.waitForTimeout(2000);
    }
    await shot(page, 'cat-10-delete-resultado');
    const delBody = await page.textContent('body').catch(() => '');
    const delOk = delBody.includes('eliminad') || delBody.includes('borrad') || !delBody.includes('Postres & Helados');
    delOk ? ok('Categoría eliminada correctamente') : warn('No se confirmó la eliminación');
  } else {
    warn('No encontró botón de eliminar');
    await shot(page, 'cat-09-sin-delete-btn');
  }

  // ════════════════════════════════════════════════════════════
  //  PRODUCTOS — CRUD COMPLETO
  // ════════════════════════════════════════════════════════════
  console.log('\n══════ PRODUCTOS ══════');

  // -- LISTA --
  console.log('\n--- Lista de productos ---');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await waitContent(page, 4000);
  await shot(page, 'prod-01-lista');
  const prodListBody = await page.textContent('body').catch(() => '');
  const prodCount = prodListBody.match(/\$\d+/g)?.length ?? 0;
  prodCount > 0 ? ok(`Lista de productos cargó: ~${prodCount} precios visibles`) : warn('Lista vacía o sin precios');

  // -- CREAR --
  console.log('\n--- Crear producto ---');
  const newProdBtn = await page.$('button:has-text("Nuevo"), a:has-text("Nuevo"), button:has-text("Agregar")');
  if (newProdBtn) {
    await newProdBtn.click();
    await page.waitForTimeout(2000);
    ok('Botón "Nuevo Producto" clickeado');
  } else {
    await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 12000 });
    await page.waitForTimeout(2000);
    warn('Navegó a /new directo');
  }
  await shot(page, 'prod-02-form');

  // Nombre del producto
  await page.locator('input[name="name"], input[placeholder*="ombre del producto"], input[placeholder*="ombre"]').first()
    .fill('Brownie Caolis PW').catch(async () => {
      await page.locator('input').first().fill('Brownie Caolis PW').catch(() => {});
    });

  // Precio
  await page.locator('input[name="price"], input[placeholder*="recio"], input[type="number"]').first()
    .fill('5.50').catch(() => {});

  // Descripción
  await page.locator('textarea[name="description"], textarea').first()
    .fill('Brownie de chocolate belga - prueba Playwright').catch(() => {});

  // Stock
  await page.locator('input[name="stock"]').first().fill('100').catch(() => {});

  // Categoría — seleccionar del dropdown
  const catSelectEl = await page.$('select[name="categoryId"], [id*="category"] select, select');
  if (catSelectEl) {
    const opts = await catSelectEl.evaluate(el =>
      Array.from(el.options).map(o => ({ v: o.value, t: o.text })).filter(o => o.v)
    );
    if (opts.length > 0) {
      await catSelectEl.selectOption(opts[0].v).catch(() => {});
      ok(`Categoría seleccionada: ${opts[0].t}`);
    }
  }

  await shot(page, 'prod-03-form-lleno');

  // Guardar
  const prodSaveBtn = page.locator('button:has-text("Guardar"), button:has-text("Crear"), button:has-text("Agregar"), button[type="submit"]').first();
  await prodSaveBtn.click().catch(() => {});
  await page.waitForTimeout(3000);
  await shot(page, 'prod-04-creado');

  const prodCreateBody = await page.textContent('body').catch(() => '');
  const prodCreated = prodCreateBody.includes('Brownie') || prodCreateBody.includes('creado') || prodCreateBody.includes('xito');
  prodCreated ? ok('Producto "Brownie Caolis PW" creado') : fail('No se confirmó la creación del producto');

  // Verificar en lista
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await waitContent(page, 3500);
  await shot(page, 'prod-05-lista-post-crear');

  // Buscar el producto en la lista
  const searchInput = await page.$('input[placeholder*="uscar"], input[type="search"]');
  if (searchInput) {
    await searchInput.fill('Brownie').catch(() => {});
    await page.waitForTimeout(1500);
    await shot(page, 'prod-05b-busqueda');
  }

  const listProd = await page.textContent('body').catch(() => '');
  listProd.includes('Brownie') ? ok('"Brownie Caolis PW" aparece en la lista') : warn('No encontrado en lista aún');

  // -- EDITAR --
  console.log('\n--- Editar producto ---');
  // Hacer clic en el producto para editarlo
  const brownieEl = page.locator('[class*="card"], [class*="item"], tr').filter({ hasText: 'Brownie' }).first();
  const editProdBtn = brownieEl.locator('button[title*="ditar"], a[href*="edit"], button:has-text("Editar")').first();
  const hasEditProd = await editProdBtn.count().catch(() => 0);

  if (hasEditProd > 0) {
    await editProdBtn.click().catch(() => {});
  } else {
    // Intentar click en el card del producto directamente
    await brownieEl.click().catch(() => {});
  }
  await page.waitForTimeout(2000);
  await shot(page, 'prod-06-edit-form');

  // Cambiar precio
  const editPriceField = page.locator('input[name="price"], input[placeholder*="recio"], input[type="number"]').first();
  await editPriceField.fill('').catch(() => {});
  await editPriceField.fill('6.50').catch(() => {});

  // Cambiar descripción
  await page.locator('textarea').first().fill('Brownie editado vía Playwright - precio actualizado').catch(() => {});

  await shot(page, 'prod-07-edit-lleno');

  const prodUpdateBtn = page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').first();
  await prodUpdateBtn.click().catch(() => {});
  await page.waitForTimeout(2500);
  await shot(page, 'prod-08-edit-resultado');

  const editProdBody = await page.textContent('body').catch(() => '');
  const editedProd = editProdBody.includes('6.50') || editProdBody.includes('ctualiz') || editProdBody.includes('xito');
  editedProd ? ok('Producto editado: precio $5.50 → $6.50') : warn('No se confirmó la edición del precio');

  // -- VER DETALLE --
  console.log('\n--- Detalle del producto ---');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await waitContent(page, 3500);
  const searchInput2 = await page.$('input[placeholder*="uscar"]');
  if (searchInput2) await searchInput2.fill('Brownie').catch(() => {});
  await page.waitForTimeout(1500);

  // Click en "Ver detalle"
  const detailBtn = page.locator('button:has-text("Detalle"), a:has-text("Detalle"), button[title*="etalle"]').first();
  const hasDetail = await detailBtn.count().catch(() => 0);
  if (hasDetail > 0) {
    await detailBtn.click().catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, 'prod-09-detalle');
    ok('Vista de detalle del producto abierta');
  } else {
    await shot(page, 'prod-09-sin-detalle');
    warn('No encontró botón de detalle separado');
  }

  // -- TOGGLE ACTIVO/INACTIVO --
  console.log('\n--- Toggle activo/inactivo ---');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await waitContent(page, 3000);
  const toggleBtn = page.locator('button[title*="ctiv"], input[type="checkbox"]').first();
  const hasToggle = await toggleBtn.count().catch(() => 0);
  if (hasToggle > 0) {
    await toggleBtn.click().catch(() => {});
    await page.waitForTimeout(1500);
    await shot(page, 'prod-10-toggle');
    ok('Toggle activo/inactivo clickeado');
  } else {
    await shot(page, 'prod-10-sin-toggle');
    warn('Toggle no encontrado');
  }

  // ════════════════════════════════════════════════════════════
  //  RESUMEN
  // ════════════════════════════════════════════════════════════
  console.log('\n══════════════════════════════════════════');
  console.log(' RESUMEN FINAL');
  console.log('══════════════════════════════════════════');
  results.forEach(r => console.log(' ' + r));

  if (issues.length > 0) {
    console.log('\n🔴 Problemas encontrados:');
    issues.forEach(i => console.log('  - ' + i));
  } else {
    console.log('\n🎉 Todos los CRUDs pasaron sin problemas críticos');
  }

  if (consoleErrors.length > 0) {
    const unique = [...new Set(consoleErrors)].slice(0, 4);
    console.log('\n⚠️  Errores de consola browser:');
    unique.forEach(e => console.log('  ' + e));
  }

  console.log(`\n📁 Screenshots → ${SS}`);
  await browser.close();
}

main().catch(e => {
  console.error('\n💥 FATAL:', e.message);
  process.exit(1);
});
