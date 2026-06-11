import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { buildReceipt, buildComanda, buildCajaSummary, buildPrecuenta } from './escpos/receiptBuilder';
import { sendRawToPrinter, listPrinters } from './printer/linuxPrinter';
import { PrintRequest, ComandaRequest, ComandaItem, PrecuentaRequest } from './types/printRequest';
import { startPrintQueueListener } from './firestore/printQueueListener';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '6441', 10);

const RECEIPT_PRINTER = process.env.RECEIPT_PRINTER || process.env.PRINTER_NAME || 'POS-58';
const KITCHEN_PRINTER = process.env.KITCHEN_PRINTER || RECEIPT_PRINTER;
const BAR_PRINTER     = process.env.BAR_PRINTER     || RECEIPT_PRINTER;

// ── Modos de estacion ──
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

const BATIDO_JUGO_PATTERN = /batido|jugo|smoothie|licuado/i;

function isBatidoOrJugo(item: ComandaItem): boolean {
  return BATIDO_JUGO_PATTERN.test(item.name);
}

function isZoneOrder(data: ComandaRequest): boolean {
  const ot = (data.orderType ?? '').toLowerCase();
  if (ot === 'en mesa' || ot === 'para llevar') return false;
  if (data.table && ot === '') return false;
  return true;
}

// CORS abierto — el servicio solo escucha en 127.0.0.1, no es accesible desde la red
app.use(cors({ origin: '*' }));

app.use(express.json({ limit: '1mb' }));

// ── Health check ──
app.get('/status', (_req, res) => {
  res.json({
    status: 'ok',
    platform: 'linux',
    stationMode,
    stationLabel: STATION_LABELS[stationMode],
    printers: { receipt: RECEIPT_PRINTER, kitchen: KITCHEN_PRINTER, bar: BAR_PRINTER },
    timestamp: new Date().toISOString(),
    version: '2.2.0-linux',
  });
});

// ── Listar impresoras Linux (CUPS) ──
app.get('/printers', async (_req, res) => {
  try {
    const printers = await listPrinters();
    res.json({
      printers,
      configured: { receipt: RECEIPT_PRINTER, kitchen: KITCHEN_PRINTER, bar: BAR_PRINTER },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error desconocido';
    res.status(500).json({ error: 'No se pudo listar impresoras', detail: message });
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
    console.log(`[Factura] Orden #${data.orderNumber} - ${data.items.length} items - Total: $${data.total}`);
    const buffer = buildReceipt(data);
    await sendRawToPrinter(RECEIPT_PRINTER, buffer);
    console.log(`[Factura] Orden #${data.orderNumber} impresa en ${RECEIPT_PRINTER}`);
    res.json({ success: true, message: `Factura impresa para orden #${data.orderNumber}`, bytes: buffer.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Factura] Error:', message);
    res.status(500).json({ error: message });
  }
});

// ── Filtrar items de barra segun modo bar-1 / bar-2 ──
function filterBarItemsForMode(items: ComandaItem[], data: ComandaRequest): ComandaItem[] {
  if (stationMode === 'bar-1' || stationMode === 'kitchen+1') {
    const fromZone = isZoneOrder(data);
    return items.filter((item) => {
      if (isBatidoOrJugo(item)) return true;
      return !fromZone;
    });
  }
  if (stationMode === 'bar-2') {
    const fromZone = isZoneOrder(data);
    return items.filter((item) => {
      if (isBatidoOrJugo(item)) return false;
      return fromZone;
    });
  }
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
    console.log(`[Comanda] Orden #${data.orderNumber} - ${data.items.length} items - ${data.table ?? data.orderType ?? 'N/A'} (${origin}) [${STATION_LABELS[stationMode]}]`);

    const allBarItems: ComandaItem[] = data.items.filter((item) => item.station === 'BAR');
    const kitchenItems: ComandaItem[] = data.items.filter((item) => item.station !== 'BAR');
    const results: string[] = [];

    if (kitchenItems.length > 0 && (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1')) {
      const buffer = buildComanda({ ...data, items: kitchenItems }, 'COCINA');
      await sendRawToPrinter(KITCHEN_PRINTER, buffer);
      console.log(`[Comanda] ${kitchenItems.length} items → Cocina (${KITCHEN_PRINTER})`);
      results.push(`${kitchenItems.length} items a cocina`);
    }

    const shouldPrintBar = stationMode === 'both' || stationMode === 'bar' || stationMode === 'bar-1' || stationMode === 'bar-2' || stationMode === 'kitchen+1';
    if (allBarItems.length > 0 && shouldPrintBar) {
      const barItemsForThisMode = filterBarItemsForMode(allBarItems, data);
      if (barItemsForThisMode.length > 0) {
        const label = stationMode === 'bar-1' ? 'BARRA 1' : stationMode === 'bar-2' ? 'BARRA 2' : 'BARRA';
        const buffer = buildComanda({ ...data, items: barItemsForThisMode }, label);
        await sendRawToPrinter(BAR_PRINTER, buffer);
        console.log(`[Comanda] ${barItemsForThisMode.length} items → ${label} (${BAR_PRINTER})`);
        results.push(`${barItemsForThisMode.length} items a ${label.toLowerCase()}`);
      } else {
        const reason = stationMode === 'bar-1' ? 'items de zona (van a bar 2)' : 'batidos/jugos o items de mesa (van a bar 1)';
        console.log(`[Comanda] ${allBarItems.length} items de barra omitidos: ${reason}`);
      }
    }

    if (data.cajaSummary && (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1')) {
      const summaryBuffer = buildCajaSummary({ ...data, items: data.items });
      await sendRawToPrinter(RECEIPT_PRINTER, summaryBuffer);
      console.log(`[Comanda] Resumen de caja impreso en ${RECEIPT_PRINTER}`);
      results.push('resumen en caja');
    }

    if (results.length === 0) {
      console.log(`[Comanda] Orden #${data.orderNumber} - no aplica para este equipo (${STATION_LABELS[stationMode]})`);
      res.json({ success: true, message: `No aplica para este equipo`, skipped: true });
      return;
    }

    console.log(`[Comanda] Orden #${data.orderNumber} procesada: ${results.join(', ')}`);
    res.json({ success: true, message: `Comanda enviada: ${results.join(', ')}`, kitchenItems: kitchenItems.length, barItems: allBarItems.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Comanda] Error:', message);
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
    console.log(`[Precuenta] Orden #${data.orderNumber} - ${data.items.length} items - Total: $${data.total}`);
    const buffer = buildPrecuenta(data);
    await sendRawToPrinter(RECEIPT_PRINTER, buffer);
    console.log(`[Precuenta] Orden #${data.orderNumber} impresa en ${RECEIPT_PRINTER}`);
    res.json({ success: true, message: `Precuenta impresa para orden #${data.orderNumber}`, bytes: buffer.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Precuenta] Error:', message);
    res.status(500).json({ error: message });
  }
});

// ── Preguntar modo de estacion al iniciar ──
function askStationMode(): Promise<StationMode> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

    console.log('');
    console.log('╔══════════════════════════════════════════════════╗');
    console.log('║   Arena Restobar - Print Service v2.2 (Linux)   ║');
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
const CERT_PATH = path.join(__dirname, '..', 'certs', 'server.crt');
const KEY_PATH = path.join(__dirname, '..', 'certs', 'server.key');
const useHttps = fs.existsSync(CERT_PATH) && fs.existsSync(KEY_PATH);

function printBanner(protocol: string) {
  console.log('');
  console.log('='.repeat(50));
  console.log(`  Modo: ${STATION_LABELS[stationMode]}`);
  console.log(`  ${protocol}://127.0.0.1:${PORT}`);
  console.log('  Impresoras:');
  if (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1') {
    console.log(`    Cocina:  ${KITCHEN_PRINTER}`);
  }
  if (stationMode !== 'kitchen') {
    console.log(`    Barra:   ${BAR_PRINTER}`);
  }
  if (stationMode === 'both' || stationMode === 'kitchen' || stationMode === 'kitchen+1') {
    console.log(`    Factura: ${RECEIPT_PRINTER}`);
  }
  console.log('='.repeat(50));
  console.log('');
  console.log('Esperando trabajos de impresion...');
}

async function start() {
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
  } else {
    stationMode = await askStationMode();
  }

  if (useHttps) {
    const server = https.createServer({
      cert: fs.readFileSync(CERT_PATH),
      key: fs.readFileSync(KEY_PATH),
    }, app);
    server.listen(PORT, '127.0.0.1', () => {
      console.log('[HTTPS] Certificado encontrado — modo seguro activado.');
      printBanner('https');
      startPrintQueueListener();
    });
  } else {
    const server = http.createServer(app);
    server.listen(PORT, '127.0.0.1', () => {
      printBanner('http');
      startPrintQueueListener();
    });
  }
}

start();
