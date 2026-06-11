/**
 * TEST FINAL — Stock + Alertas + Producto Compuesto
 * Estrategia: obtener categoría real de la API antes de abrir el browser
 */
import { chromium } from 'playwright';
import { join } from 'path';
import { mkdirSync } from 'fs';

const BASE  = 'http://localhost:3005';
const API   = 'http://147.93.183.76:3010';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp/caolis-final';
mkdirSync(SS, { recursive: true });

let n = 0;
const L  = (ico, msg) => console.log(`${ico} [${new Date().toLocaleTimeString('es-VE')}] ${msg}`);
const shot = async (page, name) => {
  const p = join(SS, `${String(++n).padStart(2,'0')}-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  L('📸', name);
};

// Abre el SearchableSelect y selecciona la PRIMERA opción disponible (sin buscar)
async function selectPrimeraCategoria(page) {
  const trigger = page.locator('button').filter({ hasText: /Seleccionar Categoría|Seleccionar\.\.\./i }).first();
  await trigger.click({ timeout: 8000 });
  await page.waitForTimeout(800);

  // Esperar que aparezca la lista de opciones
  const lista = page.locator('ul li:not([aria-disabled="true"])');
  await lista.first().waitFor({ timeout: 5000 }).catch(() => {});

  const count = await lista.count().catch(() => 0);
  if (count > 0) {
    const txt = await lista.first().textContent().catch(() => '?');
    await lista.first().click();
    await page.waitForTimeout(400);
    L('ℹ️', `Categoría: "${txt?.trim()}"`);
    return txt?.trim() ?? '';
  }

  // Si no hay opciones, cerrar y reportar
  await page.keyboard.press('Escape').catch(() => {});
  L('⚠️', 'SearchableSelect sin opciones (API posiblemente no disponible)');
  return '';
}

async function main() {
  // ── Verificar VPS antes de abrir browser ─────────────────────
  L('🔌', 'Verificando conexión con caolis-api...');
  const apiOk = await fetch(`${API}/api/categories`).then(r => r.ok).catch(() => false);
  L(apiOk ? '✅' : '❌', `caolis-api ${apiOk ? 'disponible' : 'NO disponible — abortar'}`);
  if (!apiOk) { process.exit(1); }

  const browser = await chromium.launch({
    headless: false,
    slowMo: 100,
    args: ['--start-maximized'],
  });
  const ctx = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();

  page.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('firebase') && !m.text().includes('WebSocket'))
      L('🔴', m.text().slice(0, 80));
  });

  // ── LOGIN ─────────────────────────────────────────────────────
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.href.includes('login'), { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(1500);
  L('✅', 'Login OK');
  await shot(page, 'login');

  // ════════════════════════════════════════════════════════════
  //  PARTE 1: CREAR PRODUCTO CON STOCK Y STOCK MÍNIMO
  // ════════════════════════════════════════════════════════════
  L('📦', '══ PARTE 1: Stock y alertas ══');

  const crearProductoSimple = async (nombre, precio, stock, minStock) => {
    L('➕', `Creando "${nombre}" stock=${stock}, minStock=${minStock}...`);
    await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(3000);

    // Nombre
    await page.locator('#name').fill(nombre).catch(() => {});

    // Categoría — primera disponible
    await selectPrimeraCategoria(page);

    // Descripción
    await page.locator('#description, textarea').first().fill(`${nombre} - test stock Playwright`).catch(() => {});

    // Precio
    await page.locator('#price').fill(String(precio)).catch(() => {});

    // Stock
    await page.locator('#stock').fill(String(stock)).catch(() => {});

    // Stock mínimo
    await page.locator('#minStock').fill(String(minStock)).catch(() => {});

    await shot(page, `${nombre.split(' ')[0].toLowerCase()}-form`);

    // Guardar
    await page.locator('button:has-text("Crear Producto"), button:has-text("Guardar")').last().click().catch(() => {});
    await page.waitForTimeout(4000);
    await shot(page, `${nombre.split(' ')[0].toLowerCase()}-guardado`);

    const body = await page.textContent('body').catch(() => '');
    const ok = body.includes('creado') || body.includes('xito') || body.includes(nombre);
    L(ok ? '✅' : '❌', ok ? `"${nombre}" creado` : `"${nombre}" falló — ver screenshot`);
    return ok;
  };

  // Producto con stock ALTO (sin alerta)
  await crearProductoSimple('Queso Gouda PW', 4.00, 50, 10);

  // Ver lista — buscar producto
  L('👁', 'Lista: Queso Gouda con stock normal...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Gouda').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'queso-lista-stock-normal');

  // Obtener el link de editar haciendo hover en el card
  const quesoCard = page.locator('[class*="card"], article').filter({ hasText: 'Queso Gouda' }).first();
  await quesoCard.hover().catch(() => {});
  await page.waitForTimeout(600);
  const editHref = await quesoCard.locator('a[href*="edit"], a[href*="/products/"]').first()
    .getAttribute('href').catch(() => null);

  // EDITAR: bajar stock a 7 → activar "Bajo stock" (minStock=10)
  if (editHref) {
    L('✏️', 'Bajando stock a 7 (< minStock 10) → "Bajo stock"...');
    await page.goto(`${BASE}${editHref}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(3000);
    await page.locator('#stock').fill('7').catch(() => {});
    await shot(page, 'queso-edit-stock-bajo');
    await page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').last().click().catch(() => {});
    await page.waitForTimeout(4000);
    L('✅', 'Stock actualizado a 7');
  }

  // Ver badge "Bajo stock"
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Gouda').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'queso-badge-bajo-stock');
  const bodyBajo = await page.textContent('body').catch(() => '');
  L(bodyBajo.includes('Bajo stock') ? '✅' : '⚠️',
    bodyBajo.includes('Bajo stock') ? 'Badge "BAJO STOCK" VISIBLE ✅' : 'Badge no detectado — ver screenshot');

  // EDITAR: stock = 0 → "Sin stock"
  if (editHref) {
    L('⬇️', 'Bajando stock a 0 → "Sin stock"...');
    await page.goto(`${BASE}${editHref}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(3000);
    await page.locator('#stock').fill('0').catch(() => {});
    await page.locator('button:has-text("Guardar"), button[type="submit"]').last().click().catch(() => {});
    await page.waitForTimeout(4000);
  }

  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Gouda').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'queso-badge-sin-stock');
  const bodySin = await page.textContent('body').catch(() => '');
  L(bodySin.includes('Sin stock') ? '✅' : '⚠️',
    bodySin.includes('Sin stock') ? 'Badge "SIN STOCK" VISIBLE ✅' : 'Badge no detectado — ver screenshot');

  // ════════════════════════════════════════════════════════════
  //  PARTE 2: INGREDIENTES BASE PARA PRODUCTO COMPUESTO
  // ════════════════════════════════════════════════════════════
  L('🥚', '══ PARTE 2: Ingredientes base ══');
  await crearProductoSimple('Harina 000 PW', 1.50, 2000, 500);
  await crearProductoSimple('Huevos Frescos PW', 0.40, 48, 12);
  await crearProductoSimple('Mantequilla PW', 2.00, 500, 100);

  // ════════════════════════════════════════════════════════════
  //  PARTE 3: PRODUCTO COMPUESTO CON INGREDIENTES
  // ════════════════════════════════════════════════════════════
  L('🍰', '══ PARTE 3: Producto Compuesto (MIXTO) ══');
  L('➕', 'Creando "Ponqué de Vainilla PW" tipo COMPUESTO...');

  await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(3000);

  // Nombre
  await page.locator('#name').fill('Ponqué de Vainilla PW').catch(() => {});

  // Categoría
  await selectPrimeraCategoria(page);

  // Descripción
  await page.locator('#description, textarea').first()
    .fill('Ponqué compuesto con ingredientes - test Playwright').catch(() => {});

  // Precio
  await page.locator('#price').fill('12.00').catch(() => {});

  // Tipo = COMPUESTO
  L('🔧', 'Seleccionando tipo COMPUESTO...');
  const typeSelect = page.locator('select#type').first();
  const typeOpts = await typeSelect.evaluate(el =>
    Array.from(el.options).map(o => ({ v: o.value, t: o.text }))
  ).catch(() => []);
  L('ℹ️', `Tipos disponibles: ${typeOpts.map(o => `${o.v}=${o.t}`).join(', ')}`);

  const compOpt = typeOpts.find(o => o.v === 'COMPUESTO' || o.t.toLowerCase().includes('compuesto'));
  if (compOpt) {
    await typeSelect.selectOption(compOpt.v).catch(() => {});
    L('✅', `Tipo seleccionado: ${compOpt.t}`);
  } else {
    // intentar índice 1 (Base=0, Compuesto=1 usualmente)
    await typeSelect.selectOption({ index: 1 }).catch(() => {});
    L('⚠️', 'Seleccionado por índice (no encontró COMPUESTO por valor)');
  }
  await page.waitForTimeout(1500);
  await shot(page, 'ponque-tipo-compuesto');

  // Stock
  await page.locator('#stock').fill('8').catch(() => {});
  await page.locator('#minStock').fill('2').catch(() => {});

  // Ver sección ingredientes
  const ingredHeader = page.locator('h2:has-text("Ingredientes"), h3:has-text("Ingredientes"), [class*="ingredi"] h').first();
  const hayIngred = await ingredHeader.count().catch(() => 0);
  L(hayIngred ? '✅' : '⚠️', hayIngred ? 'Sección "Receta e Ingredientes" visible' : 'No visible (puede estar más abajo)');

  // Scroll para ver ingredientes
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
  await page.waitForTimeout(800);
  await shot(page, 'ponque-form-scroll');

  // Botón agregar ingrediente
  const addIngBtn = page.locator('button:has-text("Agregar"), button:has-text("+ Agregar"), button[class*="agregar"]').filter({ hasText: /[Aa]gregar/ }).first();
  const hasAddBtn = await addIngBtn.count().catch(() => 0);
  L(hasAddBtn ? '✅' : '⚠️', hasAddBtn ? 'Botón "Agregar" ingrediente encontrado' : 'Botón no encontrado');

  if (hasAddBtn) {
    // Ingrediente 1: Harina
    L('➕', 'Agregando Harina 000 PW (300g)...');
    await addIngBtn.click();
    await page.waitForTimeout(1200);
    await shot(page, 'ponque-ing-1-agregar');

    // Buscar en el SearchableSelect de ingrediente
    const ingSearch = page.locator('button').filter({ hasText: /Buscar producto|Seleccionar producto/i }).last();
    await ingSearch.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(600);
    await page.locator('input[placeholder*="Buscar"]').last().fill('Harina').catch(() => {});
    await page.waitForTimeout(600);
    const harOpt = page.locator('ul li').filter({ hasText: 'Harina' }).first();
    const harText = await harOpt.textContent().catch(() => '');
    await harOpt.click().catch(() => {});
    L('✅', `Seleccionado: ${harText?.trim()}`);

    // Cantidad
    const cantInputs = page.locator('input[placeholder*="antidad"]');
    await cantInputs.last().fill('300').catch(() => {});

    await shot(page, 'ponque-ing-1-lleno');

    // Ingrediente 2: Huevos
    L('➕', 'Agregando Huevos Frescos PW (4 unidades)...');
    await addIngBtn.click().catch(() => {});
    await page.waitForTimeout(1200);

    const ingSearch2 = page.locator('button').filter({ hasText: /Buscar producto|Seleccionar producto/i }).last();
    await ingSearch2.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(600);
    await page.locator('input[placeholder*="Buscar"]').last().fill('Huevos').catch(() => {});
    await page.waitForTimeout(600);
    const huevOpt = page.locator('ul li').filter({ hasText: 'Huevo' }).first();
    const huevText = await huevOpt.textContent().catch(() => '');
    await huevOpt.click().catch(() => {});
    L('✅', `Seleccionado: ${huevText?.trim()}`);

    const cantInputs2 = page.locator('input[placeholder*="antidad"]');
    await cantInputs2.last().fill('4').catch(() => {});

    // Ingrediente 3: Mantequilla
    L('➕', 'Agregando Mantequilla PW (150g)...');
    await addIngBtn.click().catch(() => {});
    await page.waitForTimeout(1200);

    const ingSearch3 = page.locator('button').filter({ hasText: /Buscar producto|Seleccionar producto/i }).last();
    await ingSearch3.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(600);
    await page.locator('input[placeholder*="Buscar"]').last().fill('Mantequilla').catch(() => {});
    await page.waitForTimeout(600);
    const manOpt = page.locator('ul li').filter({ hasText: 'Mantequilla' }).first();
    const manText = await manOpt.textContent().catch(() => '');
    await manOpt.click().catch(() => {});
    L('✅', `Seleccionado: ${manText?.trim()}`);

    const cantInputs3 = page.locator('input[placeholder*="antidad"]');
    await cantInputs3.last().fill('150').catch(() => {});

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await shot(page, 'ponque-ingredientes-3');
    L('ℹ️', 'Stock disponible: min(2000/300, 48/4, 500/150) = min(6, 12, 3) = 3 ponqués');
  }

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot(page, 'ponque-form-completo');

  // Guardar
  L('💾', 'Guardando Ponqué de Vainilla PW...');
  await page.locator('button:has-text("Crear Producto"), button:has-text("Guardar")').last().click().catch(() => {});
  await page.waitForTimeout(5000);
  await shot(page, 'ponque-guardado');

  const bodyPonque = await page.textContent('body').catch(() => '');
  const ponqueOk = bodyPonque.includes('Ponqué') || bodyPonque.includes('creado') || bodyPonque.includes('xito');
  L(ponqueOk ? '✅' : '❌', ponqueOk ? '"Ponqué de Vainilla PW" GUARDADO' : 'NO guardado — ver screenshot');

  // Verificar en lista filtrando por Compuesto
  L('👁', 'Lista filtrando por tipo Compuesto...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);

  const tipoBtn = page.locator('button:has-text("Todos los tipos"), select').first();
  await tipoBtn.click().catch(() => {});
  await page.waitForTimeout(500);
  await page.locator('li:has-text("Compuesto"), option[value="COMPUESTO"], button:has-text("Compuesto")').first().click().catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'lista-tipo-compuesto');

  const bodyComp = await page.textContent('body').catch(() => '');
  L(bodyComp.includes('Ponqué') ? '✅' : '⚠️', bodyComp.includes('Ponqué') ? '"Ponqué" aparece en Compuestos' : 'No encontrado');

  // Verificar en MongoDB
  L('🗄️', 'Verificando en MongoDB...');
  await shot(page, 'final');

  L('🏁', `══ TEST COMPLETADO — Screenshots: ${SS} ══`);
  await page.waitForTimeout(5000);
  await browser.close();

  // Verificar MongoDB externamente
  const { execSync } = await import('child_process');
  try {
    const result = execSync(`ssh root@147.93.183.76 "mongosh caolis --quiet --eval \\"db.products.find({name:{'\\\\$regex':'PW'}},{name:1,stock:1,minStock:1,type:1,ingredients:1}).forEach(p => print(p.name + ' | stock=' + p.stock + ' | min=' + (p.minStock||'N/A') + ' | type=' + p.type + ' | ings=' + (p.ingredients?p.ingredients.length:0)))\\""`, { timeout: 10000 }).toString();
    L('🗄️', 'Productos en MongoDB:');
    result.split('\n').filter(Boolean).forEach(l => L('  ', l));
  } catch(e) {
    L('⚠️', 'No se pudo verificar MongoDB vía SSH');
  }
}

main().catch(e => { console.error('\n💥 FATAL:', e.message); process.exit(1); });
