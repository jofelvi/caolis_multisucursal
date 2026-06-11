import { Injectable, Logger } from '@nestjs/common';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as crypto from 'crypto';

const execAsync = promisify(exec);

export interface VoucherOcrData {
  raw: string;
  refs: string[]; // numeros >= 6 digitos (refs reales del banco)
  shortRefs: string[]; // ultimos 4 digitos de cada ref (lo que ingresa el mesonero)
  amountsBs: number[];
  codesAprob: string[];
  type: string | null; // CREDIT, DEBIT, MASTERCARD, MAESTRO, VISA
  status: string | null; // APROBADO, RECHAZADO, etc
  durationMs: number;
}

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);

  /**
   * Pre-procesa la imagen (auto-orient, resize, gris, gamma) y corre tesseract.
   * Devuelve los datos parseados del voucher POS. Si tesseract o el preprocesado
   * fallan, devuelve un objeto vacio con `raw=""` (no lanza).
   */
  async extractVoucherData(imagePath: string): Promise<VoucherOcrData> {
    const t0 = Date.now();
    const empty: VoucherOcrData = {
      raw: '',
      refs: [],
      shortRefs: [],
      amountsBs: [],
      codesAprob: [],
      type: null,
      status: null,
      durationMs: 0,
    };

    if (!imagePath) return empty;
    try {
      await fs.access(imagePath);
    } catch {
      this.logger.warn(`OCR: imagen no existe ${imagePath}`);
      return empty;
    }

    const tmpName = `ocr-${crypto.randomBytes(6).toString('hex')}.jpg`;
    const tmpPath = path.join(os.tmpdir(), tmpName);

    try {
      // 1. Pre-procesar con ImageMagick: auto-orient + resize + gris + nitidez.
      //    El resize a 1200px del lado largo acelera el OCR sin perder texto.
      //    El '>' del resize debe ir entre comillas para que el shell no lo
      //    interprete como redirect (causaba "unable to open image '200'").
      await execAsync(
        `convert "${imagePath}" -auto-orient -resize "1200x1200>" -colorspace Gray -level "0%,100%,0.5" "${tmpPath}"`,
        { timeout: 15_000 },
      );

      // 2. Tesseract en español (psm 6 = uniform block of text, ideal para voucher).
      const { stdout } = await execAsync(
        `tesseract "${tmpPath}" - -l spa --psm 6`,
        { timeout: 20_000, maxBuffer: 1024 * 1024 },
      );

      const raw = stdout || '';
      const result = this.parseVoucherText(raw);
      result.durationMs = Date.now() - t0;
      return result;
    } catch (err: any) {
      this.logger.warn(
        `OCR fallo para ${path.basename(imagePath)}: ${err?.message || err}`,
      );
      return { ...empty, durationMs: Date.now() - t0 };
    } finally {
      // Cleanup tmp file (no esperamos)
      fs.unlink(tmpPath).catch(() => undefined);
    }
  }

  /**
   * Parsea el texto crudo del OCR del voucher POS y extrae:
   *   - refs largas (>= 8 digitos) y sus ultimos 4 (que es lo que ingresa el mesonero)
   *   - montos en Bs
   *   - codigos de aprobacion (4-8 digitos despues de "Cod Aprob")
   *   - tipo de tarjeta
   *   - estado (aprobado/rechazado)
   */
  parseVoucherText(text: string): VoucherOcrData {
    // ─── Filtros de exclusion (telefonos VE + cedulas) ───
    // Antes capturabamos cualquier numero de 8+ digitos como "ref", lo que
    // generaba falsos positivos masivos: telefonos Pago Movil (0412XXXXXXX)
    // y cedulas (8 digitos sin keyword) terminaban como shorts y disparaban
    // "ref no ingresada" en cada voucher. Ahora los excluimos primero.
    const phones = new Set<string>();
    const cis = new Set<string>();

    // 1) Telefonos venezolanos: moviles 0(4{12,14,16,24,26}) + 7 digitos.
    //    El "0" inicial es opcional porque a veces el OCR lo come.
    const phoneAnyPattern = /\b0?4(?:12|14|16|24|26)\d{7}\b/g;
    let pm: RegExpExecArray | null;
    while ((pm = phoneAnyPattern.exec(text)) !== null) {
      phones.add(pm[0].replace(/\D/g, ''));
    }

    // 2) Telefonos con keyword (mas permisivos en formato)
    const phoneKeywordPattern =
      /(?:Tel(?:[eé]fono)?|Cel(?:ular)?|M[oó]vil|Telf|Origen|Destino)\.?:?\s*(0?\d{10,11})/gi;
    while ((pm = phoneKeywordPattern.exec(text)) !== null) {
      phones.add(pm[1].replace(/\D/g, ''));
    }

    // 3) Cedulas con keyword (CI, Cedula, Documento, RIF)
    const ciPattern =
      /(?:CI|C\.?I\.?|C[eé]dula|Documento|Doc|RIF)\.?:?\s*[VEJGP]?-?\s*(\d{6,9})/gi;
    while ((pm = ciPattern.exec(text)) !== null) {
      cis.add(pm[1].replace(/\D/g, ''));
    }

    // ─── Refs reales ───
    // 4) Refs con keyword explicito (alta confianza)
    const refKeywordPattern =
      /(?:Ref(?:erencia)?|N[uú]mero|Operaci[oó]n|Op\b|Confirmaci[oó]n|Comprobante|Movimiento|Aprobaci[oó]n|Autorizaci[oó]n|RFF|REF|Reff?)\.?:?\s*(\d{4,})/gi;
    const refs = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = refKeywordPattern.exec(text)) !== null) {
      const n = m[1];
      if (!phones.has(n) && !cis.has(n)) refs.add(n);
    }

    // 5) Fallback: numeros 9-20 digitos sin keyword. Refs bancarias suelen
    //    ser 10-12; cedulas son 6-9 (las dejamos fuera). Telefonos son 10-11
    //    pero se filtran por pattern arriba.
    const allLong = text.match(/\d{9,20}/g) || [];
    for (const n of allLong) {
      if (phones.has(n)) continue;
      if (/^0?4(?:12|14|16|24|26)\d{7}$/.test(n)) {
        phones.add(n);
        continue;
      }
      if (cis.has(n)) continue;
      refs.add(n);
    }

    // Ultimos 4 digitos de cada ref REAL (lo que ingresa el mesonero al cobrar).
    // Importante: derivamos shorts solo de refs reales, NO de telefonos/cedulas
    // (eso causaba el falso positivo de "8363" en cada voucher cuando 8363 era
    // los ultimos 4 de la cedula del titular).
    const shortRefs = Array.from(refs).map((r) => r.slice(-4));

    // Montos en Bs: "Bs 19.000,00" / "Bs. 12.859,96" / "Vonto Bs 19000"
    // Tesseract a veces lee "Bs" como "Es" o "8s" — aceptamos varios prefijos.
    const amountRegex = /(?:Bs|Es|8s|BS)\.?\s*([\d.,]+)/gi;
    const amountsBs = new Set<number>();
    let am: RegExpExecArray | null;
    while ((am = amountRegex.exec(text)) !== null) {
      const n = this.parseBsAmount(am[1]);
      if (n != null && n > 0) amountsBs.add(n);
    }

    // Cod Aprob: numero corto despues de "Cod Aprob", "Aprob", "Auth", etc.
    const aprobRegex = /(?:Cod\s*Aprob|Aprob|Auth)\.?:?\s*(\d{3,8})/gi;
    const codesAprob = new Set<string>();
    let cm: RegExpExecArray | null;
    while ((cm = aprobRegex.exec(text)) !== null) codesAprob.add(cm[1]);

    // Tipo de tarjeta
    const typeMatch = text.match(/(MASTERCARD|MAESTRO|VISA|AMEX|CREDIT|DEBIT)/i);
    const type = typeMatch ? typeMatch[1].toUpperCase() : null;

    // Status
    const statusMatch = text.match(/(APROBADO|RECHAZADO|DENEGADO|ANULADO)/i);
    const status = statusMatch ? statusMatch[1].toUpperCase() : null;

    return {
      raw: text.slice(0, 1500),
      refs: Array.from(refs),
      shortRefs: Array.from(new Set(shortRefs)),
      amountsBs: Array.from(amountsBs),
      codesAprob: Array.from(codesAprob),
      type,
      status,
      durationMs: 0,
    };
  }

  /**
   * Convierte "19.000,00" o "19,000.00" o "19000" a number.
   * Maneja formato latino (coma decimal) y anglo.
   */
  private parseBsAmount(s: string): number | null {
    if (!s) return null;
    let clean = s.trim();
    // Si tiene coma decimal (19.000,00) → quitar puntos miles, cambiar coma por punto
    if (/,\d{1,2}$/.test(clean)) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      // formato anglo: 19,000.00 → quitar comas
      clean = clean.replace(/,/g, '');
    }
    const n = parseFloat(clean);
    return isFinite(n) ? n : null;
  }

  /**
   * Extrae datos de una imagen de Orden de Compra (proveedor → empresa).
   * Usa el mismo pipeline de ImageMagick + Tesseract que extractVoucherData.
   * Retorna los datos estructurados para pre-llenar el formulario de PO.
   */
  async extractPurchaseOrderData(imagePath: string): Promise<{
    raw: string;
    supplierName?: string;
    orderNumber?: string;
    date?: string;
    items: Array<{ name: string; quantity: number; unitPrice?: number }>;
    totalAmount?: number;
    confidence: 'high' | 'medium' | 'low';
    durationMs: number;
  }> {
    const t0 = Date.now();
    const empty = { raw: '', items: [], confidence: 'low' as const, durationMs: 0 };

    if (!imagePath) return empty;
    try { await fs.access(imagePath); } catch { return empty; }

    const tmpName = `ocr-po-${crypto.randomBytes(6).toString('hex')}.jpg`;
    const tmpPath = path.join(os.tmpdir(), tmpName);

    try {
      // Pre-procesar igual que voucher
      await execAsync(
        `convert "${imagePath}" -auto-orient -resize "1200x1200>" -colorspace Gray -level "0%,100%,0.5" "${tmpPath}"`,
        { timeout: 15_000 },
      );
      const { stdout } = await execAsync(
        `tesseract "${tmpPath}" - -l spa --psm 6`,
        { timeout: 20_000, maxBuffer: 1024 * 1024 },
      );

      const text = stdout || '';
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

      // ── Extraer proveedor ──
      let supplierName: string | undefined;
      const supplierKw = /(?:proveedor|empresa|emitido por|de:|from:|supplier|vendedor)[:.]?\s*(.+)/i;
      for (const line of lines) {
        const m = line.match(supplierKw);
        if (m && m[1].length > 2 && m[1].length < 80) { supplierName = m[1].trim(); break; }
      }

      // ── Extraer número de orden/factura ──
      let orderNumber: string | undefined;
      const orderKw = /(?:n[°ú]|no\.?|orden|factura|order|invoice|ref\.?)[\s:#]*([A-Z0-9\-/]+)/i;
      for (const line of lines) {
        const m = line.match(orderKw);
        if (m && m[1].length >= 3) { orderNumber = m[1].trim(); break; }
      }

      // ── Extraer fecha ──
      let date: string | undefined;
      const dateRx = /\b(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})\b/;
      for (const line of lines) {
        const m = line.match(dateRx);
        if (m) { date = m[1]; break; }
      }

      // ── Extraer total ──
      let totalAmount: number | undefined;
      const totalRx = /(?:total|monto total|gran total|amount due|total a pagar)[\s:$]*([0-9.,]+)/i;
      for (const line of lines) {
        const m = line.match(totalRx);
        if (m) { const n = this.parseBsAmount(m[1]); if (n && n > 0) { totalAmount = n; break; } }
      }

      // ── Extraer items (líneas con patrón: texto + número + precio) ──
      const items: Array<{ name: string; quantity: number; unitPrice?: number }> = [];
      const itemRx = /^(.{3,40}?)\s+(\d+(?:[.,]\d+)?)\s+\$?\s*([0-9]{1,6}[.,]\d{0,2})?/;
      const skipWords = /total|subtotal|iva|igualitario|descuento|envio|flete|impuesto|fecha|numero|proveedor|empresa/i;

      for (const line of lines) {
        if (skipWords.test(line)) continue;
        const m = line.match(itemRx);
        if (m) {
          const qty = parseFloat(m[2].replace(',', '.'));
          if (qty > 0 && qty < 10000) {
            const unitPrice = m[3] ? this.parseBsAmount(m[3]) : undefined;
            items.push({ name: m[1].trim(), quantity: qty, unitPrice: unitPrice ?? undefined });
          }
        }
      }

      // Nivel de confianza basado en datos extraídos
      const score = (supplierName ? 1 : 0) + (orderNumber ? 1 : 0) + (date ? 1 : 0) + (items.length > 0 ? 2 : 0);
      const confidence: 'high' | 'medium' | 'low' = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';

      return { raw: text.slice(0, 2000), supplierName, orderNumber, date, items, totalAmount, confidence, durationMs: Date.now() - t0 };
    } catch (err: any) {
      this.logger.warn(`OCR PO failed for ${path.basename(imagePath)}: ${err?.message}`);
      return { ...empty, durationMs: Date.now() - t0 };
    } finally {
      fs.unlink(tmpPath).catch(() => undefined);
    }
  }

  /**
   * Resuelve la URL publica de un comprobante a su path local en disco.
   * URL: https://arena-api.odincodex.com/uploads/payment-proofs/{orderId}/{name}
   * Path: /var/www/arena-api/uploads/payment-proofs/{orderId}/{name}
   */
  resolveLocalPath(url: string): string | null {
    if (!url) return null;
    const match = url.match(/\/uploads\/payment-proofs\/([^/]+)\/([^/?#]+)/);
    if (!match) return null;
    const baseDir =
      process.env.UPLOADS_DIR ||
      '/var/www/arena-api/uploads';
    return path.join(baseDir, 'payment-proofs', match[1], match[2]);
  }
}
