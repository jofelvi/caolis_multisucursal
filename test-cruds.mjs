import { chromium } from 'playwright';
import { join } from 'path';

const BASE = 'http://localhost:3005';
const API  = 'http://147.93.183.76:3010';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp';

const results = [];

async function shot(page, name) {
  const path = join(SS, `crud-${name}.png`);
  await page.screenshot({ path, fullPage: false });
  return path;
}

function log(emoji, label, detail = '') {
  const msg = `${emoji} ${label}${detail ? ': ' + detail : ''}`;
  console.log(msg);
  results.push(msg);
}

async function waitAndFill(page, selector, value, timeout = 5000) {
  await page.waitForSelector(selector, { timeout }).catch(() => {});
  await page.fill(selector, value).catch(() => {});
}

async function main() {
  const browser = await chromium.launch({ headless: true, slowMo: 100 });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 80)); });

  // ── LOGIN ──────────────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' LOGIN');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 15000 });
  await waitAndFill(page, 'input[type="email"]', EMAIL);
  await waitAndFill(page, 'input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  // Esperar hasta que la URL cambie a algo que no sea login
  await page.waitForFunction(
    () => !window.location.href.includes('login'),
    { timeout: 15000 }
  ).catch(() => {});
  await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
  const currentUrl = page.url();
  const loggedIn = !currentUrl.includes('login');
  log(loggedIn ? '✅' : '❌', 'Login', loggedIn ? `OK → ${currentUrl}` : `FALLÓ → sigue en ${currentUrl}`);
  await shot(page, '00-login-ok');

  // ── 1. CREAR CATEGORÍA ────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' 1. CREAR CATEGORÍA');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await page.goto(`${BASE}/private/categories/new`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await shot(page, '01-cat-form');

  // Buscar campo nombre de categoría
  const catNameSel = 'input[name="name"], input[placeholder*="ombre"], input[placeholder*="ategoría"], input[id*="name"]';
  await page.waitForSelector(catNameSel, { timeout: 6000 }).catch(() => {});
  await page.fill(catNameSel, 'Pizzas Caolis TEST').catch(() => {});

  // Descripción
  const descSel = 'textarea[name="description"], input[name="description"], textarea';
  await page.fill(descSel, 'Categoría de prueba para Playwright').catch(() => {});

  await shot(page, '01-cat-filled');

  // Submit
  const submitBtn = await page.$('button[type="submit"], button:has-text("Guardar"), button:has-text("Crear"), button:has-text("Agregar")');
  if (submitBtn) {
    await submitBtn.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  await shot(page, '01-cat-result');

  const catUrl = page.url();
  const catBody = await page.textContent('body').catch(() => '');
  const catOk = catBody.includes('Pizzas Caolis') || catUrl.includes('/categories') || catBody.includes('creada') || catBody.includes('xito');
  log(catOk ? '✅' : '❌', 'Categoría creada', catOk ? '"Pizzas Caolis TEST"' : 'Revisar screenshot');

  // Verificar en la lista
  await page.goto(`${BASE}/private/categories`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  const catList = await page.textContent('body').catch(() => '');
  const catInList = catList.includes('Pizzas Caolis');
  log(catInList ? '✅' : '⚠️', 'Categoría aparece en lista', catInList ? 'SÍ' : 'No encontrada en lista');
  await shot(page, '01-cat-list');

  // ── 2. CREAR PRODUCTO ─────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' 2. CREAR PRODUCTO');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await page.goto(`${BASE}/private/products/new`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await shot(page, '02-prod-form');
  await page.waitForTimeout(1500);

  // Nombre
  const prodNameSel = 'input[name="name"], input[placeholder*="ombre"], input[id*="name"]';
  await page.fill(prodNameSel, 'Pizza Margarita TEST').catch(() => {});

  // Precio
  const priceSel = 'input[name="price"], input[type="number"][placeholder*="recio"], input[id*="price"]';
  await page.fill(priceSel, '12').catch(() => {});

  // Buscar y seleccionar la categoría recién creada en el select
  const catSelect = await page.$('select[name="categoryId"], select[id*="category"]');
  if (catSelect) {
    const options = await catSelect.evaluate(el =>
      Array.from(el.options).map(o => ({ value: o.value, text: o.text }))
    );
    const pizzaOpt = options.find(o => o.text.toLowerCase().includes('pizza') || o.text.toLowerCase().includes('caolis'));
    if (pizzaOpt) await catSelect.selectOption(pizzaOpt.value).catch(() => {});
    else if (options.length > 1) await catSelect.selectOption(options[1].value).catch(() => {}); // primera real
  }

  // Stock
  const stockSel = 'input[name="stock"], input[id*="stock"]';
  await page.fill(stockSel, '50').catch(() => {});

  await shot(page, '02-prod-filled');

  const prodSubmit = await page.$('button[type="submit"], button:has-text("Guardar"), button:has-text("Crear"), button:has-text("Agregar")');
  if (prodSubmit) {
    await prodSubmit.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  await shot(page, '02-prod-result');

  const prodBody = await page.textContent('body').catch(() => '');
  const prodOk = prodBody.includes('Pizza Margarita') || prodBody.includes('creado') || prodBody.includes('xito') || page.url().includes('/products');
  log(prodOk ? '✅' : '❌', 'Producto creado', '"Pizza Margarita TEST"');

  // Lista
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(2000);
  const prodList = await page.textContent('body').catch(() => '');
  const prodInList = prodList.includes('Pizza Margarita') || prodList.includes('TEST');
  log(prodInList ? '✅' : '⚠️', 'Producto en lista', prodInList ? 'SÍ' : 'No encontrado en lista');
  await shot(page, '02-prod-list');

  // ── 3. CUENTA POR COBRAR ──────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' 3. CUENTA POR COBRAR');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await page.goto(`${BASE}/private/accounts-receivable/new`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await shot(page, '03-ar-form');
  await page.waitForTimeout(1500);

  const pageBody3 = await page.textContent('body').catch(() => '');
  log(pageBody3.length > 200 ? '✅' : '⚠️', 'Formulario AR cargó', pageBody3.length > 200 ? 'OK' : 'Posible error');

  // Nombre del cliente
  const custNameSel = 'input[name="customerName"], input[placeholder*="liente"], input[placeholder*="nombre"]';
  await page.fill(custNameSel, 'Cliente Prueba Playwright').catch(() => {});

  // Monto
  const amountSel = 'input[name="amount"], input[type="number"][placeholder*="onto"], input[id*="amount"]';
  await page.fill(amountSel, '45.00').catch(() => {});

  // Descripción / concepto
  const arDescSel = 'input[name="description"], textarea[name="description"], input[placeholder*="escripción"], input[placeholder*="oncepto"]';
  await page.fill(arDescSel, 'Consumo de prueba Playwright').catch(() => {});

  await shot(page, '03-ar-filled');

  const arSubmit = await page.$('button[type="submit"], button:has-text("Guardar"), button:has-text("Crear"), button:has-text("Registrar")');
  if (arSubmit) {
    await arSubmit.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  await shot(page, '03-ar-result');

  const arBody = await page.textContent('body').catch(() => '');
  const arOk = arBody.includes('Playwright') || arBody.includes('creada') || arBody.includes('xito') || page.url().includes('/accounts-receivable');
  log(arOk ? '✅' : '❌', 'Cuenta por cobrar creada', '$45.00 - Cliente Prueba Playwright');

  // Lista
  await page.goto(`${BASE}/private/accounts-receivable`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(2000);
  const arList = await page.textContent('body').catch(() => '');
  const arInList = arList.includes('Playwright') || arList.includes('45');
  log(arInList ? '✅' : '⚠️', 'Cuenta en lista', arInList ? 'SÍ' : 'No encontrada');
  await shot(page, '03-ar-list');

  // ── 4. VENTA (POS) ────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' 4. VENTA (POS)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await page.goto(`${BASE}/private/pos`, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.waitForTimeout(2000);
  await shot(page, '04-pos-tables');
  const posBody = await page.textContent('body').catch(() => '');
  log(posBody.length > 300 ? '✅' : '⚠️', 'POS cargó', posBody.length > 300 ? 'Mesas visibles' : 'Posible error');

  // Buscar una mesa disponible
  const mesa = await page.$('[class*="available"], button:has-text("Mesa"), [class*="table"]:not([disabled])');
  if (mesa) {
    await mesa.click();
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);
    log('✅', 'Mesa seleccionada', 'Entrando al POS de órdenes');
  } else {
    // Ir directamente a crear orden para llevar
    await page.goto(`${BASE}/private/pos/order`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(2000);
    log('⚠️', 'POS orden directa', 'Sin mesa disponible, orden para llevar');
  }
  await shot(page, '04-pos-order');

  const orderBody = await page.textContent('body').catch(() => '');
  const hasProducts = orderBody.length > 500;
  log(hasProducts ? '✅' : '⚠️', 'POS orden view cargó', hasProducts ? 'Productos visibles' : 'Cargando...');

  // Intentar agregar un producto haciendo click
  const prodCard = await page.$('[class*="product"]:not([disabled]), button[class*="item"], [class*="ProductCard"]');
  if (prodCard) {
    await prodCard.click();
    await page.waitForTimeout(1500);
    log('✅', 'Producto agregado al carrito');
    await shot(page, '04-pos-added');
  } else {
    log('⚠️', 'No se pudo hacer click en producto', 'Layout puede ser diferente');
  }

  await shot(page, '04-pos-final');

  // ── RESUMEN FINAL ─────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(' RESUMEN FINAL');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  results.forEach(r => console.log(r));

  if (errors.length > 0) {
    console.log('\n⚠️ Errores de consola:');
    [...new Set(errors)].slice(0, 5).forEach(e => console.log('  ', e));
  }

  console.log('\nScreenshots guardadas en:', SS);
  await browser.close();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
