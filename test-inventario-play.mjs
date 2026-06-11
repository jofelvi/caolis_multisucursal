/**
 * TEST VISUAL — Descuento de inventario al pagar
 * Estrategia:
 *  1. Interceptar response de /api/orders para capturar el orderId
 *  2. Agregar productos al POS
 *  3. Guardar la orden
 *  4. Navegar directo a /pos/payment/{orderId}
 *  5. Seleccionar método y confirmar pago
 *  6. Verificar que el stock bajó
 */
import { chromium } from 'playwright';
import { join } from 'path';
import { mkdirSync } from 'fs';

const BASE  = 'http://localhost:3005';
const API   = 'http://147.93.183.76:3010';
const EMAIL = 'jofelvi07@gmail.com';
const PASS  = '123456';
const SS    = 'C:/Users/jofel/AppData/Local/Temp/caolis-inv4';
mkdirSync(SS, { recursive: true });

let n = 0;
const L    = (ico, msg) => console.log(`${ico} [${new Date().toLocaleTimeString('es-VE')}] ${msg}`);
const shot = async (page, name) => {
  const p = join(SS, `${String(++n).padStart(2,'0')}-${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  L('📸', name);
};

// Agrega un producto al carrito del POS usando dispatchEvent en el nombre (p tag)
// Solo hace click dentro de la grid de productos (excluyendo el carrito)
async function addToPOS(page, keyword) {
  const found = await page.evaluate((kw) => {
    // Buscar SOLO en el grid de productos (panel izquierdo del POS)
    // El grid de productos tiene class xl:grid-cols-5 o similar
    const productGrid = document.querySelector('.xl\\:grid, [class*="xl:grid"], div[class*="overflow-auto"]')
      || document.querySelector('div[class*="grid-cols"]')
      || document.body;

    const divs = productGrid.querySelectorAll('div[class*="cursor-pointer"]');
    for (const div of divs) {
      const pTag = div.querySelector('p[class*="font-medium"], p[class*="truncate"]');
      if (pTag && pTag.textContent?.toLowerCase().includes(kw.toLowerCase())) {
        div.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        return pTag.textContent.trim();
      }
    }
    // fallback: cualquier div cursor-pointer con ese texto
    const allDivs = document.querySelectorAll('div[class*="cursor-pointer"]');
    for (const div of allDivs) {
      if (div.textContent?.toLowerCase().includes(kw.toLowerCase()) && div.querySelector('p')) {
        const pTag = div.querySelector('p');
        div.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        return pTag?.textContent?.trim();
      }
    }
    return null;
  }, keyword);

  await page.waitForTimeout(700);
  if (found) L('✅', `"${found}" → carrito`);
  else L('⚠️', `"${keyword}" no encontrado`);
  return !!found;
}

async function main() {
  // Stock inicial desde MongoDB vía API (antes de abrir el browser)
  L('📦', 'Stock inicial desde API...');
  const stockInicial = await fetch(`${API}/api/products`, { headers: { 'X-Store-Id': 'caolis' } })
    .then(r => r.json())
    .then(prods => ({
      harina: prods.find(p => p.name?.includes('Harina 000'))?.stock ?? '?',
      huevos: prods.find(p => p.name?.includes('Huevos Frescos'))?.stock ?? '?',
    }))
    .catch(() => ({ harina: '?', huevos: '?' }));
  L('ℹ️', `Stock inicial → Harina: ${stockInicial.harina} | Huevos: ${stockInicial.huevos}`);

  const browser = await chromium.launch({ headless: false, slowMo: 150, args: ['--start-maximized'] });
  const ctx  = await browser.newContext({ viewport: null });
  const page = await ctx.newPage();

  // Interceptar respuestas de /api/orders para capturar el orderId
  let capturedOrderId = null;
  page.on('response', async (response) => {
    if (response.url().includes('/api/orders') && response.request().method() === 'POST' && response.status() < 300) {
      const body = await response.json().catch(() => null);
      if (body?._id || body?.id) {
        capturedOrderId = body._id || body.id;
        L('🎯', `orderId capturado: ${capturedOrderId}`);
      }
    }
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
  await shot(page, '01-login');

  // ── PASO 1: VER STOCK INICIAL ──────────────────────────────
  L('📋', '══ PASO 1: Stock inicial en lista ══');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);
  await page.locator('input[placeholder*="uscar"]').first().fill('Harina 000').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, '02-harina-stock-inicial');
  await page.locator('input[placeholder*="uscar"]').first().fill('Huevos Frescos').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, '03-huevos-stock-inicial');

  // ── PASO 2: POS — AGREGAR PRODUCTOS ───────────────────────
  L('🛒', '══ PASO 2: POS — agregar productos ══');
  await page.goto(`${BASE}/private/pos/order`, { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(4000);
  await shot(page, '04-pos-vacio');

  // Buscar y agregar Harina
  const search = page.locator('input[placeholder*="Buscar producto"], input[placeholder*="uscar"]').first();
  await search.fill('Harina').catch(() => {});
  await page.waitForTimeout(1500);
  await addToPOS(page, 'Harina 000');
  await shot(page, '05-harina-en-carrito');

  // Agregar Huevos
  await search.fill('Huevos').catch(() => {});
  await page.waitForTimeout(1500);
  await addToPOS(page, 'Huevos Frescos');
  await shot(page, '06-huevos-en-carrito');

  // Ver total en carrito
  const totalEl = await page.locator('text=/Total.*\\$/, text=/TOTAL/, [class*="total"]').first().textContent().catch(() => '');
  L('ℹ️', `Total carrito: ${totalEl?.trim()?.slice(0, 40)}`);

  // ── PASO 3: GUARDAR ORDEN ──────────────────────────────────
  L('💾', '══ PASO 3: Guardar orden ══');
  const procesarBtn = page.locator('button:has-text("Procesar Orden"), button:has-text("Crear Orden")').first();
  const isDisabled = await procesarBtn.isDisabled().catch(() => true);
  L(isDisabled ? '⚠️' : '✅', `Procesar Orden: disabled=${isDisabled}`);

  if (!isDisabled) {
    await procesarBtn.click();
    // Esperar a que la orden se cree (capturamos el orderId via interceptor)
    await page.waitForTimeout(5000);
    await shot(page, '07-orden-guardada');
    L('ℹ️', `orderId capturado: ${capturedOrderId || 'ninguno'}`);
  }

  // Si el interceptor no capturó el ID, intentar desde la última orden de la API
  if (!capturedOrderId) {
    L('🔍', 'Buscando orderId desde API...');
    const loginApi = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Store-Id': 'caolis' },
      body: JSON.stringify({ email: EMAIL, password: PASS }),
    }).then(r => r.json()).catch(() => ({}));
    const apiToken = loginApi.accessToken;

    if (apiToken) {
      const orders = await fetch(`${API}/api/orders?storeId=caolis`, {
        headers: { 'Authorization': `Bearer ${apiToken}`, 'X-Store-Id': 'caolis' }
      }).then(r => r.json()).catch(() => []);
      const recent = Array.isArray(orders)
        ? orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
        : null;
      capturedOrderId = recent?._id || recent?.id;
      L('ℹ️', `orderId desde API: ${capturedOrderId}`);
    }
  }

  // ── PASO 4: NAVEGAR AL PAGO ────────────────────────────────
  L('💳', '══ PASO 4: Pantalla de pago ══');
  if (capturedOrderId) {
    const payUrl = `${BASE}/private/pos/payment/${capturedOrderId}`;
    L('✅', `Navegando a: ${payUrl}`);
    await page.goto(payUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(4000);
    await shot(page, '08-pago-pantalla');
    L('ℹ️', `URL: ${page.url()}`);

    await shot(page, '09-pago-pantalla-detalle');

    // Seleccionar "Efec. $" (Efectivo USD)
    const efectivoUsd = page.locator('button:has-text("Efec. $"), button:has-text("Efectivo $"), button:has-text("Cash USD")').first();
    const hayEfUsd = await efectivoUsd.count().catch(() => 0);
    if (hayEfUsd) {
      await efectivoUsd.click();
      await page.waitForTimeout(1000);
      L('✅', 'Efec. $ seleccionado');
      await shot(page, '10-metodo-efectivo-usd');
    }

    // Ingresar el monto exacto en el input de monto
    const montoInput = page.locator('input[type="number"], input[placeholder*="onto"], input[placeholder*="0.00"]').first();
    const hayMonto = await montoInput.count().catch(() => 0);
    if (hayMonto) {
      await montoInput.fill('1.90').catch(() => {});
      await page.waitForTimeout(500);
      L('✅', 'Monto ingresado: $1.90');
    } else {
      // Intentar con el teclado numérico si existe
      const btn190 = page.locator('button:has-text("1"), button:has-text(".")').first();
      await btn190.click().catch(() => {});
    }
    await shot(page, '11-monto-ingresado');

    // Confirmar pago — buscar el botón de acción principal
    const confirmar = page.locator(
      'button:has-text("Ingresar en monto"), button:has-text("Confirmar"), button:has-text("Registrar"), button:has-text("Procesar"), button:has-text("Pagar")'
    ).filter({ hasNot: page.locator('[disabled]') }).first();
    const hayConf = await confirmar.count().catch(() => 0);
    L(hayConf ? '✅' : '⚠️', `Botón pago: ${hayConf ? (await confirmar.textContent().catch(() => '?'))?.trim() : 'no encontrado'}`);

    if (hayConf) {
      await confirmar.click();
      await page.waitForTimeout(2000);
      await shot(page, '12-post-click-confirmar');

      // Esperar la navegación al recibo o cambio de URL
      await page.waitForURL(/receipt|recibo|paid|success/, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(3000);
      await shot(page, '13-resultado-pago');
      L('✅', `URL final: ${page.url()}`);
    } else {
      // Mostrar todos los botones para debug
      const allBtns = await page.$$eval('button', bs => bs.map(b => `"${b.textContent?.trim()}"${b.disabled ? '(dis)' : ''}`).filter(t => t !== '""'));
      L('ℹ️', `Botones: ${allBtns.join(', ')}`);
      await shot(page, '12-sin-confirmar');
    }
  } else {
    L('❌', 'No hay orderId — no se puede procesar el pago');
    await shot(page, '08-sin-orderid');
  }

  // ── PASO 5: VERIFICAR STOCK BAJÓ ──────────────────────────
  L('📊', '══ PASO 5: Verificar stock ══');
  await page.waitForTimeout(2000);
  await page.goto(`${BASE}/private/products`, { waitUntil: 'domcontentloaded', timeout: 12000 });
  await page.waitForTimeout(4000);

  await page.locator('input[placeholder*="uscar"]').first().fill('Harina 000').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, '11-harina-stock-final');

  await page.locator('input[placeholder*="uscar"]').first().fill('Huevos Frescos').catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, '12-huevos-stock-final');

  // Stock final desde API
  const stockFinal = await fetch(`${API}/api/products`, { headers: { 'X-Store-Id': 'caolis' } })
    .then(r => r.json())
    .then(prods => ({
      harina: prods.find(p => p.name?.includes('Harina 000'))?.stock ?? '?',
      huevos: prods.find(p => p.name?.includes('Huevos Frescos'))?.stock ?? '?',
    }))
    .catch(() => ({ harina: '?', huevos: '?' }));

  console.log('\n══════════════════════════════════════════════');
  console.log(' REPORTE DE INVENTARIO');
  console.log('══════════════════════════════════════════════');
  console.log(` Harina 000 PW:     ${stockInicial.harina} → ${stockFinal.harina}  (esperado: ${stockInicial.harina - 1})`);
  console.log(` Huevos Frescos PW: ${stockInicial.huevos} → ${stockFinal.huevos}   (esperado: ${stockInicial.huevos - 1})`);
  const hOk = stockFinal.harina === stockInicial.harina - 1;
  const huOk = stockFinal.huevos === stockInicial.huevos - 1;
  console.log(hOk ? ' ✅ Harina descontada' : ' ⚠️  Harina sin cambio (posible falta pago confirmado)');
  console.log(huOk ? ' ✅ Huevos descontados' : ' ⚠️  Huevos sin cambio');
  console.log('══════════════════════════════════════════════\n');

  await page.waitForTimeout(4000);
  await browser.close();
}

main().catch(e => { console.error('\n💥', e.message); process.exit(1); });
