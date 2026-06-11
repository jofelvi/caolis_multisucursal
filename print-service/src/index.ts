import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { buildReceipt, buildComanda, buildCajaSummary, buildPrecuenta, buildRondaTicket } from './escpos/receiptBuilder';
import { sendRawToPrinter, listSystemPrinters } from './printer';
import { resolvePrinter } from './printer/autodetect';
import { PrintRequest, ComandaRequest, ComandaItem, PrecuentaRequest, RondaRequest } from './types/printRequest';
import { startNestjsQueueListener } from './queue/nestjsQueueListener';
import { log, logFilePath } from './logger';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '6441', 10);

// Valores default = "auto" → se resuelven en runtime con autodetect al arrancar
let RECEIPT_PRINTER = process.env.RECEIPT_PRINTER || process.env.PRINTER_NAME || 'auto';
let KITCHEN_PRINTER = process.env.KITCHEN_PRINTER || RECEIPT_PRINTER;
let BAR_PRINTER     = process.env.BAR_PRINTER     || RECEIPT_PRINTER;

// ── Modos de estacion ──
// both       = cocina + barra (todo)
// kitchen    = solo cocina
// bar        = toda la barra
// bar-1      = barra arriba: mesas + batidos/jugos de cualquier origen
// bar-2      = barra abajo: zonas, excepto batidos/jugos
// kitchen+1  = cocina + barra 1 (equipo principal arriba)
type StationMode = 'both' | 'kitchen' | 'bar' | 'bar-1' | 'bar-2' | 'kitchen+1';
let stationMode: StationMode = 'both';

const STATION_LABELS: Record<StationMode, string> = {
  both: 'COCINA + BARRA (todo)',
  kitchen: 'SOLO COCINA',
  bar: 'BARRA COMPLETA',
  'bar-1': 'BARRA 1 (arriba: mesas + batidos/jugos)',
  'bar-2': 'BARRA 2 (abajo: zonas, sin batidos/jugos)',
  'kitchen+1': 'COCINA + BARRA 1 (arriba)',
};

// Patron para detectar batidos y jugos por nombre
const BATIDO_JUGO_PATTERN = /batido|jugo|smoothie|licuado/i;

function isBatidoOrJugo(item: ComandaItem): boolean {
  return BATIDO_JUGO_PATTERN.test(item.name);
}

// Determina si la orden viene de una zona (piscina, tenis, etc.) o de una mesa
function isZoneOrder(data: ComandaRequest): boolean {
  const ot = (data.orderType ?? '').toLowerCase();
  // orderType llega como texto: "Piscina", "Tenis", "Futbol", etc. para zonas
  // "En mesa" para mesas, "PARA LLEVAR" para takeaway
  if (ot === 'en mesa' || ot === 'para llevar') return false;
  // Si tiene table y no es un sector conocido, es mesa
  if (data.table && ot === '') return false;
  // Cualquier otro orderType (Piscina, Tenis, etc.) es zona
  return true;
}

// CORS abierto — el servicio solo escucha en 127.0.0.1, no es accesible desde la red
app.use(cors({ origin: '*' }));

app.use(express.json({ limit: '1mb' }));

// ── Logging de requests entrantes ──
app.use((req, _res, next) => {
  if (req.method !== 'GET') {
    log.info('HTTP', `${req.method} ${req.path} — body keys: ${Object.keys(req.body ?? {}).join(', ') || '(vacío)'}`);
  }
  next();
});

// ── Health check ──
app.get('/status', (_req, res) => {
  res.json({
    status: 'ok',
    stationMode,
    stationLabel: STATION_LABELS[stationMode],
    printers: { receipt: RECEIPT_PRINTER, kitchen: KITCHEN_PRINTER, bar: BAR_PRINTER },
    timestamp: new Date().toISOString(),
    version: '2.2.0',
  });
});

// ── Listar impresoras (Windows o Linux) ──
app.get('/printers', async (_req, res) => {
  try {
    const list = await listSystemPrinters();
    res.json({
      platform: process.platform,
      printers: list,
      configured: { receipt: RECEIPT_PRINTER, kitchen: KITCHEN_PRINTER, bar: BAR_PRINTER },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({ error: 'No se pudo listar impresoras', detail: message, platform: process.platform });
  }
});

// ── Imprimir factura ──
app.post('/print', async (req, res) => {
  try {
    const data: PrintRequest = req.body;
    if (!data.items || data.items.length === 0) {
      res.status(400).json({ error: 'No items in print request' });
      return;
    }
    log.info('Factura', `Orden #${data.orderNumber} | ${data.items.length} items | Total: $${data.total} | impresora: ${RECEIPT_PRINTER}`);
    const buffer = buildReceipt(data);
    await sendRawToPrinter(RECEIPT_PRINTER, buffer);
    log.info('Factura', `Orden #${data.orderNumber} impresa OK (${buffer.length} bytes)`);
    res.json({ success: true, message: `Factura impresa para orden #${data.orderNumber}`, bytes: buffer.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error('Factura', `Error: ${message}`);
    res.status(500).json({ error: message });
  }
});

// ── Filtrar items de barra segun modo bar-1 / bar-2 ──
function filterBarItemsForMode(items: ComandaItem[], data: ComandaRequest): ComandaItem[] {
  if (stationMode === 'bar-1' || stationMode === 'kitchen+1') {
    // Bar 1 (arriba): mesas + todos los batidos/jugos sin importar origen
    const fromZone = isZoneOrder(data);
    return items.filter((item) => {
      if (isBatidoOrJugo(item)) return true;  // batidos/jugos siempre van a bar 1
      return !fromZone;                        // el resto solo si es de mesa
    });
  }
  if (stationMode === 'bar-2') {
    // Bar 2 (abajo): zonas, excepto batidos/jugos
    const fromZone = isZoneOrder(data);
    return items.filter((item) => {
      if (isBatidoOrJugo(item)) return false;  // batidos/jugos nunca van a bar 2
      return fromZone;                          // el resto solo si es de zona
    });
  }
  // Modo bar completo o both: todos los items de barra
  return items;
}

// ── Imprimir comanda — divide por estacion ──
app.post('/print-comanda', async (req, res) => {
  try {
    const data: ComandaRequest = req.body;
    if (!data.items || data.items.length === 0) {
      res.status(400).json({ error: 'No items in comanda request' });
      return;
    }
    const origin = isZoneOrder(data) ? 'zona' : 'mesa';
    log.info('Comanda', `Orden #${data.orderNumber} | ${data.items.length} items | ${data.table ?? data.orderType ?? 'N/A'} (${origin}) | modo=${STATION_LABELS[stationMode]}`);

    const allBarItems: ComandaItem[] = data.items.filter((item) => item.station === 'BAR');
    const kitchenItems: ComandaItem[] = data.items.filter((item) => item.station !== 'BAR');
    const results: string[] = [];

    // Cocina: imprimir si el modo lo permite
    if (kitchenItems.length > 0 && (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1')) {
      const buffer = buildComanda({ ...data, items: kitchenItems }, 'COCINA');
      await sendRawToPrinter(KITCHEN_PRINTER, buffer);
      log.info('Comanda', `${kitchenItems.length} items → Cocina (${KITCHEN_PRINTER})`);
      results.push(`${kitchenItems.length} items a cocina`);
    }

    // Barra: filtrar segun el modo
    const shouldPrintBar = stationMode === 'both' || stationMode === 'bar' || stationMode === 'bar-1' || stationMode === 'bar-2' || stationMode === 'kitchen+1';
    if (allBarItems.length > 0 && shouldPrintBar) {
      const barItemsForThisMode = filterBarItemsForMode(allBarItems, data);
      if (barItemsForThisMode.length > 0) {
        const label = stationMode === 'bar-1' ? 'BARRA 1' : stationMode === 'bar-2' ? 'BARRA 2' : 'BARRA';
        const buffer = buildComanda({ ...data, items: barItemsForThisMode }, label);
        await sendRawToPrinter(BAR_PRINTER, buffer);
        log.info('Comanda', `${barItemsForThisMode.length} items → ${label} (${BAR_PRINTER})`);
        results.push(`${barItemsForThisMode.length} items a ${label.toLowerCase()}`);
      } else {
        const reason = stationMode === 'bar-1' ? 'items de zona (van a bar 2)' : 'batidos/jugos o items de mesa (van a bar 1)';
        log.info('Comanda', `${allBarItems.length} items de barra omitidos: ${reason}`);
      }
    }

    // Resumen de caja (solo en modo ambas o cocina)
    if (data.cajaSummary && (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1')) {
      const summaryBuffer = buildCajaSummary({ ...data, items: data.items });
      await sendRawToPrinter(RECEIPT_PRINTER, summaryBuffer);
      console.log(`[Comanda] Resumen de caja impreso en ${RECEIPT_PRINTER}`);
      results.push('resumen en caja');
    }

    if (results.length === 0) {
      log.info('Comanda', `Orden #${data.orderNumber} — no aplica para este equipo (${STATION_LABELS[stationMode]})`);
      res.json({ success: true, message: `No aplica para este equipo`, skipped: true });
      return;
    }

    log.info('Comanda', `Orden #${data.orderNumber} procesada: ${results.join(', ')}`);
    res.json({ success: true, message: `Comanda enviada: ${results.join(', ')}`, kitchenItems: kitchenItems.length, barItems: allBarItems.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error('Comanda', `Error: ${message}`);
    res.status(500).json({ error: message });
  }
});

// ── Imprimir precuenta ──
app.post('/print-precuenta', async (req, res) => {
  try {
    const data: PrecuentaRequest = req.body;
    if (!data.items || data.items.length === 0) {
      res.status(400).json({ error: 'No items in precuenta request' });
      return;
    }
    log.info('Precuenta', `Orden #${data.orderNumber} | ${data.items.length} items | Total: $${data.total} | impresora: ${RECEIPT_PRINTER}`);
    const buffer = buildPrecuenta(data);
    await sendRawToPrinter(RECEIPT_PRINTER, buffer);
    log.info('Precuenta', `Orden #${data.orderNumber} impresa OK (${buffer.length} bytes)`);
    res.json({ success: true, message: `Precuenta impresa para orden #${data.orderNumber}`, bytes: buffer.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error('Precuenta', `Error: ${message}`);
    res.status(500).json({ error: message });
  }
});

// ── Imprimir ticket de ronda (pack products: tobos, cajas) ──
app.post('/print-ronda', async (req, res) => {
  try {
    const data: RondaRequest = req.body;
    if (!data.productName || !data.rondaNum) {
      res.status(400).json({ error: 'Faltan campos requeridos (productName, rondaNum)' });
      return;
    }
    log.info('Ronda', `#${data.rondaNum} | ${data.productName} | ${data.tableName ?? 'sin mesa'} | ${data.totalDelivered}/${data.totalUnits}`);
    const buffer = buildRondaTicket(data);
    await sendRawToPrinter(BAR_PRINTER, buffer);
    log.info('Ronda', `Ticket ronda #${data.rondaNum} impreso OK (${buffer.length} bytes)`);
    res.json({ success: true, rondaNum: data.rondaNum, bytes: buffer.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    log.error('Ronda', `Error: ${message}`);
    res.status(500).json({ error: message });
  }
});

// ── Preguntar modo de estacion al iniciar ──
function askStationMode(): Promise<StationMode> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    console.log('');
    console.log('╔══════════════════════════════════════════════════╗');
    console.log('║     Arena Restobar - Print Service v2.2         ║');
    console.log('╠══════════════════════════════════════════════════╣');
    console.log('║                                                 ║');
    console.log('║   Selecciona que comandas imprimir:              ║');
    console.log('║                                                 ║');
    console.log('║   1. Cocina + Barra (todo en un equipo)         ║');
    console.log('║   2. Solo Cocina                                ║');
    console.log('║   3. Barra completa                             ║');
    console.log('║   4. Barra 1 (arriba: mesas + batidos/jugos)    ║');
    console.log('║   5. Barra 2 (abajo: zonas, sin batidos/jugos)  ║');
    console.log('║   6. Cocina + Barra 1 (equipo principal)        ║');
    console.log('║                                                 ║');
    console.log('╚══════════════════════════════════════════════════╝');
    console.log('');

    const ask = () => {
      rl.question('  Opcion [1-6]: ', (answer) => {
        const trimmed = answer.trim();
        const modes: Record<string, StationMode> = {
          '1': 'both', '': 'both',
          '2': 'kitchen',
          '3': 'bar',
          '4': 'bar-1',
          '5': 'bar-2',
          '6': 'kitchen+1',
        };
        const mode = modes[trimmed];
        if (mode) {
          rl.close();
          resolve(mode);
        } else {
          console.log('  Opcion no valida. Ingresa 1, 2, 3, 4, 5 o 6.');
          ask();
        }
      });
    };
    ask();
  });
}

// ── Iniciar servidor ──
const PFX_PATH = path.join(__dirname, '..', '..', 'certs', 'print-service.pfx');
const useHttps = fs.existsSync(PFX_PATH);

function printBanner(protocol: string) {
  log.info('Start', '='.repeat(50));
  log.info('Start', `  Arena Restobar - Print Service`);
  log.info('Start', `  Modo   : ${STATION_LABELS[stationMode]}`);
  log.info('Start', `  URL    : ${protocol}://127.0.0.1:${PORT}`);
  log.info('Start', `  Log    : ${logFilePath()}`);
  if (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1') {
    log.info('Start', `  Cocina : ${KITCHEN_PRINTER}`);
  }
  if (stationMode !== 'kitchen') {
    log.info('Start', `  Barra  : ${BAR_PRINTER}`);
  }
  if (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1') {
    log.info('Start', `  Factura: ${RECEIPT_PRINTER}`);
  }
  log.info('Start', '='.repeat(50));
  log.info('Start', 'Esperando trabajos de impresión...');
}

async function start() {
  // Permitir pasar modo por argumento para no preguntar
  const arg = process.argv[2];
  const argModes: Record<string, StationMode> = {
    '--both': 'both',
    '--kitchen': 'kitchen',
    '--bar': 'bar',
    '--bar-1': 'bar-1',
    '--bar-2': 'bar-2',
    '--kitchen+1': 'kitchen+1',
  };
  const argMode = arg ? argModes[arg] : undefined;

  if (argMode) {
    stationMode = argMode;
  } else if (process.env.STATION_MODE) {
    const envMode = `--${process.env.STATION_MODE}` as keyof typeof argModes;
    stationMode = argModes[envMode] ?? await askStationMode();
  } else {
    stationMode = await askStationMode();
  }

  // Resolver impresoras (auto-detect si es necesario)
  console.log('');
  const receipt = await resolvePrinter(RECEIPT_PRINTER, 'Factura');
  const kitchen = await resolvePrinter(KITCHEN_PRINTER, 'Cocina');
  const bar     = await resolvePrinter(BAR_PRINTER,     'Barra');
  RECEIPT_PRINTER = receipt.name;
  KITCHEN_PRINTER = kitchen.name;
  BAR_PRINTER     = bar.name;
  if (!RECEIPT_PRINTER) {
    console.error('[ERROR] Ninguna impresora configurada ni detectada. Revisa el .env.');
    process.exit(1);
  }

  const API_URL = process.env.API_URL || 'https://arena-api.odincodex.com';
  const LOCAL_PRINT_URL = `http://127.0.0.1:${PORT}`;

  // ── Dump de configuración al arrancar ──
  log.info('Start', `API_URL      : ${API_URL}`);
  log.info('Start', `LOCAL_URL    : ${LOCAL_PRINT_URL}`);
  log.info('Start', `NODE_VERSION : ${process.version}`);
  log.info('Start', `PLATFORM     : ${process.platform}`);
  log.info('Start', `.env cargado : PORT=${process.env.PORT ?? '(default 6441)'} | STATION_MODE=${process.env.STATION_MODE ?? '(arg)'}`);

  if (useHttps) {
    const pfx = fs.readFileSync(PFX_PATH);
    const server = https.createServer({ pfx, passphrase: 'arena-print' }, app);
    server.listen(PORT, '127.0.0.1', () => {
      log.info('Start', 'Certificado TLS encontrado — modo HTTPS activado');
      printBanner('https');
      startNestjsQueueListener({ apiUrl: API_URL, localPrintUrl: LOCAL_PRINT_URL });
    });
  } else {
    const server = http.createServer(app);
    server.listen(PORT, '127.0.0.1', () => {
      log.info('Start', 'Sin certificado TLS — modo HTTP (ejecuta setup-https.ps1 para HTTPS)');
      printBanner('http');
      startNestjsQueueListener({ apiUrl: API_URL, localPrintUrl: LOCAL_PRINT_URL });
    });
  }
}

start();
