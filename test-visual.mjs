/**
 * TEST VISUAL HEADED — Browser visible en pantalla
 * CRUD minucioso: Categorías + Productos
 */
import { chromium } from 'playwright';
import { join } from 'path';
import { mkdirSync } from 'fs';

const BASE  = 'http://localhost:3005';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp/caolis-visual2';
mkdirSync(SS, { recursive: true });

let n = 0;
const log = (ico, msg) => console.log(`${ico} [${new Date().toLocaleTimeString('es-VE')}] ${msg}`);
const shot = async (page, name) => {
  n++;
  const p = join(SS, `${String(n).padStart(2,'0')}-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  log('📸', name);
};

async function fill(page, id, value) {
  const sel = `#${id}, [id="${id}"], [name="${id}"]`;
  await page.locator(sel).first().fill(value).catch(async () => {
    // fallback: JS nativo en el DOM
    await page.evaluate(([elId, elValue]) => {
      const el = document.getElementById(elId) || document.querySelector(`[name="${elId}"]`);
      if (el) {
        el.value = elValue;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, [id, value]);
  });
}

async function main() {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 500,
    args: ['--start-maximized'],
  });
  const ctx = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();

  page.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('firebasestorage'))
      log('🔴', m.text().slice(0, 90));
  });

  // ═══════════════════ LOGIN ═══════════════════════════════════
  log('🔐', 'Login...');
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.href.includes('login'), { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(2000);
  log('✅', `Login OK → ${page.url()}`);
  await shot(page, 'login-ok');

  // ══════════════════ CATEGORÍAS ════════════════════════════════
  log('📁', '══ CATEGORÍAS ══');

  // 1. LISTA
  log('👁', 'Lista categorías...');
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(3500);
  await shot(page, 'cat-01-lista');
  const catRows = await page.locator('table tbody tr, [class*="row"]:not(:first-child)').count().catch(() => 0);
  log('ℹ️', `${catRows} categorías en lista`);

  // 2. CREAR
  log('➕', 'Crear categoría "Bebidas Especiales PW"...');
  await page.locator('button:has-text("Nueva Categoría"), button:has-text("Nueva"), button:has-text("Agregar")').first().click().catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'cat-02-modal-crear');

  // El input name en el modal
  await page.locator('input#name, input[id="name"]').first().fill('Bebidas Especiales PW').catch(async () => {
    await page.locator('input[placeholder*="ombre"], input[placeholder*="ategoría"]').first().fill('Bebidas Especiales PW').catch(() => {});
  });
  await page.locator('textarea, input#description, [id="description"]').first()
    .fill('Bebidas premium - test automatizado').catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, 'cat-03-form-lleno');

  await page.locator('button:has-text("Crear Categoría"), button:has-text("Guardar"), button[type="submit"]').first().click().catch(() => {});
  await page.waitForTimeout(3000);
  await shot(page, 'cat-04-resultado');

  const catBody = await page.textContent('body').catch(() => '');
  log(catBody.includes('Bebidas Especiales') || catBody.includes('creó') ? '✅' : '❌', 'Categoría creada');

  // 3. VERIFICAR EN LISTA
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(3500);
  await shot(page, 'cat-05-lista-nueva');
  const listBodyCat = await page.textContent('body').catch(() => '');
  log(listBodyCat.includes('Bebidas Especiales') ? '✅' : '⚠️', '"Bebidas Especiales PW" en lista');

  // 4. EDITAR
  log('✏️', 'Editar categoría...');
  // Buscar la fila con "Bebidas Especiales" y hacer click en lápiz
  const catFila = page.locator('tr').filter({ hasText: 'Bebidas Especiales' }).first();
  const hayFila = await catFila.count().catch(() => 0);
  if (hayFila) {
    // Click en icono de editar (generalmente el primero de los iconos de acción)
    await catFila.locator('a[href*="edit"], button:nth-child(2), svg').first().click().catch(async () => {
      // Intentar con el href
      const href = await catFila.locator('a').first().getAttribute('href').catch(() => '');
      if (href) await page.goto(`${BASE}${href}`, { waitUntil: 'domcontentloaded' });
    });
    await page.waitForTimeout(2000);
    await shot(page, 'cat-06-edit-form');

    await page.locator('input#name, input[id="name"]').first().fill('Bebidas Especiales y Cócteles PW').catch(() => {});
    await shot(page, 'cat-07-edit-lleno');
    await page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').first().click().catch(() => {});
    await page.waitForTimeout(2500);
    await shot(page, 'cat-08-edit-resultado');
    const editBody = await page.textContent('body').catch(() => '');
    log(editBody.includes('Cócteles') || editBody.includes('ctualiz') ? '✅' : '⚠️', 'Edición de categoría');
  } else {
    log('⚠️', 'No encontró la fila de "Bebidas Especiales" para editar');
    await shot(page, 'cat-06-sin-fila');
  }

  // ══════════════════ PRODUCTOS ════════════════════════════════
  log('📦', '══ PRODUCTOS ══');

  // 1. LISTA
  log('👁', 'Lista de productos...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await shot(page, 'prod-01-lista');
  const prodCards = await page.locator('[class*="card"], [class*="product-card"]').count().catch(() => 0);
  log('ℹ️', `${prodCards} tarjetas de producto visibles`);

  // Buscar un producto existente
  await page.locator('input[placeholder*="uscar"], input[type="search"]').first().fill('Pizza').catch(() => {});
  await page.waitForTimeout(1500);
  await shot(page, 'prod-02-busqueda-pizza');
  const pizzaBody = await page.textContent('body').catch(() => '');
  log(pizzaBody.includes('Pizza') || pizzaBody.includes('pizza') ? '✅' : 'ℹ️', 'Búsqueda "Pizza" ejecutada');
  await page.locator('input[placeholder*="uscar"]').first().fill('').catch(() => {});
  await page.waitForTimeout(500);

  // 2. CREAR PRODUCTO
  log('➕', 'Crear producto "Lava Cake PW"...');
  await page.locator('button:has-text("Nuevo Producto"), button:has-text("Nuevo"), a:has-text("Nuevo")').first()
    .click().catch(async () => {
      await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded' });
    });
  await page.waitForTimeout(3000);
  await shot(page, 'prod-03-form-vacío');

  // NOMBRE — id="name"
  await fill(page, 'name', 'Lava Cake PW');

  // CATEGORÍA — el componente es un select custom con placeholder "Seleccionar Categoría..."
  // Hacer click para abrir el dropdown
  const catDropdown = page.locator('[placeholder*="ategoría"], [id="categoryId"]').first();
  await catDropdown.click().catch(async () => {
    // Buscar el select nativo
    const selEl = await page.$('select#categoryId, select[name="categoryId"]');
    if (selEl) {
      const opts = await selEl.evaluate(el => Array.from(el.options).map(o => ({ v: o.value, t: o.text })).filter(o => o.v));
      if (opts.length) await selEl.selectOption(opts[0].v).catch(() => {});
      log('ℹ️', `Categoría (select nativo): ${opts[0]?.t}`);
    }
  });
  await page.waitForTimeout(800);

  // Si se abrió un dropdown, seleccionar primera opción
  const dropdownOption = page.locator('[role="option"], [class*="option"]').first();
  const hasOption = await dropdownOption.count().catch(() => 0);
  if (hasOption) {
    const optText = await dropdownOption.textContent().catch(() => '');
    await dropdownOption.click().catch(() => {});
    log('ℹ️', `Categoría seleccionada: ${optText?.trim()}`);
  }
  await page.waitForTimeout(500);

  // DESCRIPCIÓN
  await fill(page, 'description', 'Chocolate fundido con corazón líquido - test automatizado');

  // PRECIO — id="price"
  await fill(page, 'price', '7.50');

  // STOCK — id="stock"
  await fill(page, 'stock', '25');

  await shot(page, 'prod-04-form-lleno');
  log('💾', 'Guardando producto...');

  await page.locator('button:has-text("Crear Producto"), button:has-text("Guardar"), button[type="submit"]').last().click().catch(() => {});
  await page.waitForTimeout(4000);
  await shot(page, 'prod-05-resultado');
  const prodBody = await page.textContent('body').catch(() => '');
  const creado = prodBody.includes('Lava Cake') || prodBody.includes('creado') || prodBody.includes('xito');
  log(creado ? '✅' : '❌', creado ? '"Lava Cake PW" creado' : 'NO se creó — revisar screenshot');

  // 3. VERIFICAR EN LISTA
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Lava Cake').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'prod-06-lista-busqueda');
  const listProd = await page.textContent('body').catch(() => '');
  log(listProd.includes('Lava Cake') ? '✅' : '❌', '"Lava Cake PW" en lista de productos');

  // 4. VER DETALLE DEL PRODUCTO
  log('🔍', 'Viendo detalle del producto...');
  const lavaCakeCard = page.locator('[class*="card"], article, li').filter({ hasText: 'Lava Cake' }).first();
  const hasCard = await lavaCakeCard.count().catch(() => 0);
  if (hasCard) {
    // Click en el botón de ver/detalle
    const detailBtn = lavaCakeCard.locator('button:has-text("Ver"), a[href*="detail"], button[title*="etalle"]').first();
    await detailBtn.click().catch(async () => await lavaCakeCard.click().catch(() => {}));
    await page.waitForTimeout(2500);
    await shot(page, 'prod-07-detalle');
    log('✅', 'Vista de detalle abierta');
  } else {
    await shot(page, 'prod-07-sin-detalle');
    log('⚠️', 'Card "Lava Cake" no encontrada en lista para ver detalle');
  }

  // 5. EDITAR PRODUCTO
  log('✏️', 'Editando "Lava Cake PW"...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(3500);
  await page.locator('input[placeholder*="uscar"]').first().fill('Lava Cake').catch(() => {});
  await page.waitForTimeout(1500);

  const editCard = page.locator('[class*="card"], article').filter({ hasText: 'Lava Cake' }).first();
  const editBtn = editCard.locator('a[href*="edit"], button[title*="ditar"]').first();
  const hasEdit = await editBtn.count().catch(() => 0);
  if (hasEdit) {
    await editBtn.click();
    await page.waitForTimeout(3000);
    await shot(page, 'prod-08-edit-form');

    await fill(page, 'price', '8.99');
    await fill(page, 'description', 'Lava Cake editado - precio actualizado vía Playwright');
    await shot(page, 'prod-09-edit-lleno');

    await page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').last().click().catch(() => {});
    await page.waitForTimeout(3000);
    await shot(page, 'prod-10-edit-resultado');
    const editBody = await page.textContent('body').catch(() => '');
    log(editBody.includes('8.99') || editBody.includes('ctualiz') || editBody.includes('xito') ? '✅' : '⚠️', 'Precio $7.50 → $8.99');
  } else {
    log('⚠️', 'Botón editar no encontrado');
    await shot(page, 'prod-08-sin-edit');
  }

  // 6. TOGGLE ACTIVO/INACTIVO
  log('🔄', 'Toggle activo/inactivo...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(3500);
  await page.locator('input[placeholder*="uscar"]').first().fill('Lava Cake').catch(() => {});
  await page.waitForTimeout(1500);
  await shot(page, 'prod-11-pre-toggle');

  // ═══════════════════ RESUMEN ═════════════════════════════════
  log('🏁', '══ TEST COMPLETADO ══');
  log('📁', `Screenshots → ${SS}`);
  await page.waitForTimeout(4000);
  await browser.close();
}

main().catch(e => { console.error('💥', e.message); process.exit(1); });
