import type { Browser, ElementHandle, Page } from 'puppeteer';
import puppeteer from 'puppeteer';

type TextCleaner = (text: string) => string;

export const getPriceBcvFromAPI = async (): Promise<{
  rate: string;
  source: string;
}> => {
  const response = await fetch('https://bcv-api.rafnixg.dev/rates/', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`API respondió con status ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();

  if (!data.dollar || isNaN(parseFloat(data.dollar))) {
    throw new Error('Respuesta de API inválida o sin dato de dólar');
  }

  return { rate: String(data.dollar), source: 'bcv-api (rafnixg)' };
};

export const getPriceBcvFromScraper = async (): Promise<{
  rate: string;
  source: string;
}> => {
  let browser: Browser | null = null;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-web-security',
        '--disable-features=IsolateOrigins,site-per-process',
      ] as string[],
    });

    const page: Page = await browser.newPage();
    await page.setBypassCSP(true);
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    );

    await page.goto(
      'https://www.bcv.org.ve/seccionportal/tipo-de-cambio-oficial-del-bcv',
      { waitUntil: 'domcontentloaded' as const, timeout: 30000 },
    );

    const selectors = [
      '#dolar .centrado strong',
      '#dolar strong',
      '.centrado strong',
      '#dolar',
    ];

    let element: ElementHandle<Element> | null = null;
    let usedSelector = '';

    for (const selector of selectors) {
      try {
        await page.waitForSelector(selector, { timeout: 5000 });
        element = await page.$(selector);
        if (element) {
          usedSelector = selector;
          break;
        }
      } catch {
        continue;
      }
    }

    if (!element) {
      throw new Error(`Elemento de precio no encontrado (selector: ${usedSelector})`);
    }

    const rawText: string | null = await element.evaluate((el: Element) => el.textContent);

    if (!rawText) {
      throw new Error('El elemento de precio no contiene texto');
    }

    const cleanPriceText: TextCleaner = (text: string): string =>
      text
        .replace(/\s+/g, ' ')
        .replace(/[^\d,]/g, '')
        .replace(',', '.')
        .trim();

    return { rate: cleanPriceText(rawText), source: 'bcv-scraper (puppeteer)' };
  } finally {
    if (browser) {
      try { await browser.close(); } catch { /* ignorar */ }
    }
  }
};

export const getPriceBcvFromDolarApi = async (): Promise<{
  rate: string;
  source: string;
}> => {
  const response = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`dolarapi respondio con status ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();

  if (!data.promedio || isNaN(parseFloat(String(data.promedio)))) {
    throw new Error('Respuesta de dolarapi invalida o sin dato de promedio');
  }

  return { rate: String(data.promedio), source: 'bcv-api (dolarapi)' };
};

export const getPriceBcv = async (): Promise<{
  rate: string;
  source: string;
}> => {
  try {
    return await getPriceBcvFromDolarApi();
  } catch { /* fallback */ }

  try {
    return await getPriceBcvFromAPI();
  } catch { /* fallback */ }

  try {
    return await getPriceBcvFromScraper();
  } catch { /* fallback */ }

  return { rate: '50.00', source: 'default (fallback)' };
};
