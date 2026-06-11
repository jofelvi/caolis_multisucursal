import { chromium } from 'playwright';
import { writeFileSync } from 'fs';
import { join } from 'path';

const BASE = 'http://localhost:3005';
const EMAIL = 'jofelvi07@gmail.com';
const PASS = '123456';
const SS_DIR = 'C:/Users/jofel/AppData/Local/Temp';

async function shot(page, name) {
  const path = join(SS_DIR, `caolis-${name}.png`);
  await page.screenshot({ path, fullPage: false });
  console.log(`📸 ${name} → ${path}`);
  return path;
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  // Capturar errores de consola
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  console.log('\n=== 1. PÁGINA DE LOGIN ===');
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 15000 });
  const title = await page.title();
  console.log('Título:', title);
  await shot(page, '1-login');

  // Verificar texto del login
  const loginText = await page.textContent('body').catch(() => '');
  const hasArena = loginText.includes('Arena Restobar');
  const hasCaolis = loginText.includes('Caolis') || loginText.includes('sistema');
  console.log('¿Dice "Arena Restobar"?', hasArena ? '❌ SÍ' : '✅ NO');
  console.log('¿Menciona Caolis/sistema?', hasCaolis ? '✅ SÍ' : '⚠️ NO');

  console.log('\n=== 2. LOGIN ===');
  await page.fill('input[type="email"], input[name="email"], #email', EMAIL).catch(() => {});
  await page.fill('input[type="password"], input[name="password"], #password', PASS).catch(() => {});
  await shot(page, '2-login-filled');
  await page.click('button[type="submit"]').catch(() => {});
  await page.waitForNavigation({ timeout: 8000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});

  const urlAfterLogin = page.url();
  console.log('URL después del login:', urlAfterLogin);
  await shot(page, '3-post-login');

  console.log('\n=== 3. DASHBOARD ===');
  await page.goto(`${BASE}/private/dashboard`, { waitUntil: 'networkidle', timeout: 12000 }).catch(() => {});
  await shot(page, '4-dashboard');

  // Verificar selector de tiendas en header
  const storeSelector = await page.$('[data-testid="store-selector"], button:has-text("Caolis"), button:has-text("Bur")');
  console.log('Selector de tienda visible:', storeSelector ? '✅ SÍ' : '⚠️ No encontrado');

  // Buscar texto "Arena Restobar" en el dashboard
  const dashText = await page.textContent('body').catch(() => '');
  console.log('¿"Arena Restobar" en dashboard?', dashText.includes('Arena Restobar') ? '❌ SÍ' : '✅ NO');

  console.log('\n=== 4. TIENDAS ===');
  await page.goto(`${BASE}/private/stores`, { waitUntil: 'networkidle', timeout: 12000 }).catch(() => {});
  await shot(page, '5-stores');
  const storesText = await page.textContent('body').catch(() => '');
  console.log('¿Hay tiendas?', storesText.includes('caolis') || storesText.includes("Bur's") ? '✅ SÍ' : '⚠️ Sin tiendas');

  console.log('\n=== 5. PRODUCTOS ===');
  await page.goto(`${BASE}/private/products`, { waitUntil: 'networkidle', timeout: 12000 }).catch(() => {});
  await shot(page, '6-products');
  const prodText = await page.textContent('body').catch(() => '');
  const hasProducts = prodText.length > 500;
  console.log('¿Hay productos cargados?', hasProducts ? '✅ SÍ' : '❌ NO');
  // Buscar primer producto
  const firstProd = await page.$('h3, td, .product-name, [class*="product"]');
  if (firstProd) {
    const prodName = await firstProd.textContent().catch(() => '');
    console.log('Primer elemento de producto:', prodName?.trim()?.slice(0, 50));
  }

  console.log('\n=== 6. SIDEBAR — verificar módulos eliminados ===');
  const sidebarText = await page.textContent('nav, aside, [class*="sidebar"]').catch(() => '');
  console.log('¿"Comisiones" en sidebar?', sidebarText.includes('Comision') ? '❌ SÍ (debe estar eliminado)' : '✅ NO');
  console.log('¿"Liquidaciones" en sidebar?', sidebarText.includes('Liquidacion') ? '❌ SÍ (debe estar eliminado)' : '✅ NO');
  console.log('¿"Calendario" en sidebar?', sidebarText.includes('Calendario') ? '❌ SÍ (debe estar eliminado)' : '✅ NO');
  console.log('¿"Tiendas" en sidebar?', sidebarText.includes('Tiendas') ? '✅ SÍ' : '⚠️ NO encontrado');

  if (errors.length > 0) {
    console.log('\n=== ERRORES DE CONSOLA ===');
    errors.slice(0, 5).forEach(e => console.log('  ❌', e.slice(0, 120)));
  } else {
    console.log('\n✅ Sin errores de consola');
  }

  await browser.close();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
