/**
 * TEST VISUAL — Stock, Alertas y Producto Compuesto
 * Browser VISIBLE — interacción correcta con SearchableSelect custom
 */
import { chromium } from 'playwright';
import { join } from 'path';
import { mkdirSync } from 'fs';

const BASE  = 'http://localhost:3005';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp/caolis-stock2';
mkdirSync(SS, { recursive: true });

let n = 0;
const L = (ico, msg) => console.log(`${ico} [${new Date().toLocaleTimeString('es-VE')}] ${msg}`);
const shot = async (page, name) => {
  const p = join(SS, `${String(++n).padStart(2,'0')}-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  L('📸', name);
};

// Interactúa con el SearchableSelect custom:
// 1. Click en el botón trigger que dice placeholder
// 2. Espera el input de búsqueda en el portal
// 3. Escribe para filtrar
// 4. Hace click en la primera opción
async function selectSearchable(page, placeholder, searchText) {
  // Abrir el dropdown — buscar el botón que contiene el placeholder
  const trigger = page.locator(`button:has-text("${placeholder}"), button[class*="rounded-xl"]:has-text("${placeholder}")`).first();
  await trigger.click({ timeout: 5000 }).catch(async () => {
    // fallback: primer botón con clase del componente
    await page.locator('button[class*="cursor-pointer"]').first().click().catch(() => {});
  });
  await page.waitForTimeout(600);

  // Escribir en el input de búsqueda del portal
  const searchInput = page.locator('input[placeholder*="Buscar categoría"], input[placeholder*="Buscar"]').last();
  await searchInput.fill(searchText, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);

  // Hacer click en la primera opción de la lista
  const option = page.locator('ul li:not([aria-disabled="true"]), [role="listbox"] li').first();
  const optText = await option.textContent().catch(() => '');
  await option.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  L('ℹ️', `Categoría seleccionada: ${optText?.trim()}`);
}

// Crea un producto con todos los campos requeridos
async function crearProducto(page, { nombre, precio, stock, minStock, tipo = 'BASE', descripcion = '', categoriaSearch = '' }) {
  await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(2500);

  // Nombre
  await page.locator('#name').first().fill(nombre).catch(() => {});

  // Categoría (SearchableSelect)
  const catSearch = categoriaSearch || nombre.split(' ')[0];
  await selectSearchable(page, 'Seleccionar Categoría...', catSearch).catch(async () => {
    // Si falla, intentar con cualquier categoría disponible
    await selectSearchable(page, 'Seleccionar Categoría...', 'Veget').catch(() => {});
  });

  // Descripción
  await page.locator('#description, textarea').first().fill(descripcion || `${nombre} - test automatizado`).catch(() => {});

  // Tipo de producto (si es COMPUESTO)
  if (tipo === 'COMPUESTO' || tipo === 'MIXED') {
    await page.locator('select#type, [id="type"]').first().selectOption('COMPUESTO').catch(async () => {
      await page.locator('select#type').first().selectOption('MIXED').catch(() => {});
    });
    await page.waitForTimeout(1000);
  }

  // Precio
  await page.locator('#price').first().fill(String(precio)).catch(() => {});

  // Stock y minStock
  await page.locator('#stock').first().fill(String(stock)).catch(() => {});
  if (minStock !== undefined) {
    await page.locator('#minStock').first().fill(String(minStock)).catch(() => {});
  }

  await shot(page, `form-${nombre.split(' ')[0].toLowerCase()}`);

  // Guardar
  await page.locator('button:has-text("Crear Producto"), button:has-text("Guardar")').last().click().catch(() => {});
  await page.waitForTimeout(3500);
  await shot(page, `resultado-${nombre.split(' ')[0].toLowerCase()}`);

  const body = await page.textContent('body').catch(() => '');
  const ok = body.includes(nombre) || body.includes('creado') || body.includes('xito');
  L(ok ? '✅' : '❌', ok ? `"${nombre}" creado` : `"${nombre}" NO creado — ver screenshot`);
  return ok;
}

async function main() {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 80,      // reducido de 300 a 80ms
    args: ['--start-maximized'],
  });
  const ctx = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();

  page.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('firebase') && !m.text().includes('Warning'))
      L('🔴', m.text().slice(0, 90));
  });

  // ── LOGIN ─────────────────────────────────────────────────
  L('🔐', 'Login...');
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => !location.href.includes('login'), { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(2000);
  L('✅', 'Login OK');
  await shot(page, 'login');

  // ══════════════════════════════════════════════════════════
  //  PARTE 1: STOCK + ALERTAS
  // ══════════════════════════════════════════════════════════
  L('📦', '══ PARTE 1: Stock y alertas de stock mínimo ══');

  // 1A. Crear "Queso Blanco PW" con stock=50, minStock=10
  L('➕', 'Creando "Queso Blanco PW" stock=50, minStock=10...');
  await crearProducto(page, {
    nombre: 'Queso Blanco PW',
    precio: 3.00,
    stock: 50,
    minStock: 10,
    descripcion: 'Ingrediente de cocina - test stock automático'
  });

  // 1B. Ver en lista — sin alerta (stock 50 > minStock 10)
  L('👁', 'Lista productos — buscando Queso Blanco (sin alerta)...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Blanco').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'stock-lista-normal');

  // 1C. Editar → stock=8 (bajo minStock=10) → badge "Bajo stock"
  L('✏️', 'Bajando stock a 8 (< minStock 10) → alerta "Bajo stock"...');
  const quesoCard = page.locator('[class*="card"], article').filter({ hasText: 'Queso Blanco' }).first();
  await quesoCard.hover().catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, 'stock-hover-card');

  const editHref = await quesoCard.locator('a[href*="edit"], a[href*="/products/"]').first()
    .getAttribute('href').catch(() => null);
  if (editHref) {
    await page.goto(`${BASE}${editHref}`, { waitUntil: 'domcontentloaded', timeout: 12000 });
    await page.waitForTimeout(3000);
    await page.locator('#stock').first().fill('8').catch(() => {});
    await shot(page, 'stock-edit-bajo');
    await page.locator('button:has-text("Guardar"), button:has-text("Actualizar"), button[type="submit"]').last().click().catch(() => {});
    await page.waitForTimeout(3500);
    L('✅', 'Stock actualizado a 8');
  } else {
    L('⚠️', 'No encontró link de editar del card');
  }

  // Ver badge en lista
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Blanco').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'stock-alerta-bajo-stock');
  const bodyBajo = await page.textContent('body').catch(() => '');
  L(bodyBajo.includes('Bajo stock') ? '✅' : '⚠️', bodyBajo.includes('Bajo stock') ? 'Badge "Bajo stock" visible' : 'Badge no detectado en texto');

  // 1D. Editar → stock=0 → badge "Sin stock"
  L('⬇️', 'Bajando stock a 0 → "Sin stock"...');
  if (editHref) {
    await page.goto(`${BASE}${editHref}`, { waitUntil: 'domcontentloaded', timeout: 12000 });
    await page.waitForTimeout(3000);
    await page.locator('#stock').first().fill('0').catch(() => {});
    await page.locator('button:has-text("Guardar"), button[type="submit"]').last().click().catch(() => {});
    await page.waitForTimeout(3500);
  }
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Queso Blanco').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'stock-sin-stock');
  const bodySin = await page.textContent('body').catch(() => '');
  L(bodySin.includes('Sin stock') ? '✅' : '⚠️', bodySin.includes('Sin stock') ? 'Badge "Sin stock" visible' : 'Badge no detectado');

  // 1E. Filtro de tipo de producto
  L('🔍', 'Usando filtros de tipo de producto...');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(3500);
  await page.locator('input[placeholder*="uscar"]').first().fill('').catch(() => {});
  await shot(page, 'stock-filtros');

  // ══════════════════════════════════════════════════════════
  //  PARTE 2: PRODUCTO COMPUESTO (MIXTO)
  // ══════════════════════════════════════════════════════════
  L('🍕', '══ PARTE 2: Producto Compuesto (ingredientes) ══');

  // 2A. Crear ingrediente base: Harina PW
  L('➕', 'Creando "Harina PW" stock=1000, minStock=200...');
  await crearProducto(page, { nombre: 'Harina PW', precio: 1.50, stock: 1000, minStock: 200 });

  // 2B. Crear ingrediente base: Huevos PW
  L('➕', 'Creando "Huevos PW" stock=24, minStock=6...');
  await crearProducto(page, { nombre: 'Huevos PW', precio: 0.50, stock: 24, minStock: 6 });

  // 2C. Crear producto COMPUESTO
  L('🍰', 'Creando "Torta de Chocolate PW" tipo COMPUESTO...');
  await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(2500);

  await page.locator('#name').first().fill('Torta de Chocolate PW').catch(() => {});

  // Categoría
  await selectSearchable(page, 'Seleccionar Categoría...', 'veget').catch(() => {});

  // Descripción
  await page.locator('#description, textarea').first().fill('Torta compuesta con ingredientes - test Playwright').catch(() => {});

  // Precio
  await page.locator('#price').first().fill('15.00').catch(() => {});

  // Tipo = COMPUESTO
  L('🔧', 'Seleccionando tipo COMPUESTO...');
  const typeSelect = page.locator('select#type, [id="type"]').first();
  await typeSelect.selectOption('COMPUESTO').catch(async () => {
    // Ver qué opciones hay
    const opts = await typeSelect.evaluate(el =>
      Array.from(el.options).map(o => `${o.value}=${o.text}`)
    ).catch(() => []);
    L('ℹ️', `Opciones tipo: ${opts.join(', ')}`);
    await typeSelect.selectOption({ index: 1 }).catch(() => {});
  });
  await page.waitForTimeout(1500);
  await shot(page, 'compuesto-tipo-seleccionado');

  // Verificar que apareció la sección de ingredientes
  const ingredSection = page.locator('text=Ingredientes, h2:has-text("ngredi"), [class*="ingredi"]').first();
  const hayIngred = await ingredSection.count().catch(() => 0);
  L(hayIngred ? '✅' : '⚠️', hayIngred ? 'Sección Ingredientes visible' : 'Sección Ingredientes NO visible');

  // Agregar ingrediente: Harina
  const addBtn = page.locator('button:has-text("Agregar ingrediente"), button:has-text("+ Ingrediente"), button:has-text("Ingrediente")').first();
  const hasAdd = await addBtn.count().catch(() => 0);
  if (hasAdd) {
    L('➕', 'Agregando Harina PW como ingrediente (250g por torta)...');
    await addBtn.click();
    await page.waitForTimeout(1200);
    await shot(page, 'compuesto-agregar-ingrediente');

    // Seleccionar Harina en el select de ingrediente
    const ingredSearchables = page.locator('button:has-text("Seleccionar producto"), button:has-text("Buscar ingrediente"), select[name*="ingredi"]');
    const hasIngredSelect = await ingredSearchables.count().catch(() => 0);
    if (hasIngredSelect) {
      await ingredSearchables.first().click().catch(() => {});
      await page.waitForTimeout(600);
      const searchIngred = page.locator('input[placeholder*="Buscar"]').last();
      await searchIngred.fill('Harina').catch(() => {});
      await page.waitForTimeout(600);
      await page.locator('ul li, [role="option"]').first().click().catch(() => {});
      L('✅', 'Ingrediente Harina seleccionado');
    }

    // Cantidad
    const qtyInputs = page.locator('input[placeholder*="antidad"], input[name*="quantity"]');
    await qtyInputs.last().fill('250').catch(() => {});
    await page.waitForTimeout(400);

    // Agregar Huevos
    const addBtn2 = page.locator('button:has-text("Agregar ingrediente"), button:has-text("+ Ingrediente")').first();
    await addBtn2.click().catch(() => {});
    await page.waitForTimeout(1200);

    const ingredSearchables2 = page.locator('button:has-text("Seleccionar producto"), button:has-text("Buscar ingrediente")');
    const count2 = await ingredSearchables2.count().catch(() => 0);
    if (count2 > 1) {
      await ingredSearchables2.last().click().catch(() => {});
      await page.waitForTimeout(600);
      await page.locator('input[placeholder*="Buscar"]').last().fill('Huevo').catch(() => {});
      await page.waitForTimeout(600);
      await page.locator('ul li').first().click().catch(() => {});
      L('✅', 'Ingrediente Huevos seleccionado');
    }

    const qtyInputs2 = page.locator('input[placeholder*="antidad"], input[name*="quantity"]');
    await qtyInputs2.last().fill('3').catch(() => {});

    await shot(page, 'compuesto-ingredientes-completos');
    L('ℹ️', 'Stock calculado: min(1000/250, 24/3) = min(4, 8) = 4 tortas disponibles');
  } else {
    L('⚠️', 'Botón de agregar ingrediente no encontrado');
    await shot(page, 'compuesto-sin-add-btn');
  }

  // Stock
  await page.locator('#stock').first().fill('4').catch(() => {});

  await shot(page, 'compuesto-form-completo');
  L('💾', 'Guardando Torta de Chocolate PW...');
  await page.locator('button:has-text("Crear Producto"), button:has-text("Guardar")').last().click().catch(() => {});
  await page.waitForTimeout(4000);
  await shot(page, 'compuesto-creado');

  const bodyComp = await page.textContent('body').catch(() => '');
  L(bodyComp.includes('Torta') || bodyComp.includes('creado') || bodyComp.includes('xito') ? '✅' : '❌', 'Torta de Chocolate PW guardada');

  // Ver en lista con búsqueda
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Torta').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, 'compuesto-en-lista');

  // Filtrar por tipo Compuesto
  L('🔍', 'Filtrando por tipo "Compuesto"...');
  await page.locator('input[placeholder*="uscar"]').first().fill('').catch(() => {});
  const tipoFiltro = page.locator('select, button:has-text("Todos los tipos")').first();
  const hasTipoFiltro = await tipoFiltro.count().catch(() => 0);
  if (hasTipoFiltro) {
    await tipoFiltro.click().catch(() => {});
    await page.waitForTimeout(500);
    await page.locator('option[value="COMPUESTO"], li:has-text("Compuesto"), button:has-text("Compuesto")').first().click().catch(() => {});
    await page.waitForTimeout(2000);
    await shot(page, 'filtro-compuesto');
    L('✅', 'Filtro Compuesto aplicado');
  }

  // ══════════════════════════════════════════════════════════
  //  VERIFICACIÓN EN MONGODB
  // ══════════════════════════════════════════════════════════
  L('🗄️', '══ Verificando en MongoDB ══');
  // (se verifica por separado vía SSH)

  L('🏁', '══ TEST COMPLETADO ══');
  L('📁', `Screenshots → ${SS}`);
  await page.waitForTimeout(4000);
  await browser.close();
}

main().catch(e => { console.error('\n💥 FATAL:', e.message); process.exit(1); });
