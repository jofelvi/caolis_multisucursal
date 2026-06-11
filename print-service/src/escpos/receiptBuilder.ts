import { PrintRequest, ComandaRequest, PrecuentaRequest, RondaRequest } from '../types/printRequest';
import {
  ESC_INIT,
  ESC_BOLD_ON,
  ESC_BOLD_OFF,
  ESC_ALIGN_CENTER,
  ESC_ALIGN_LEFT,
  ESC_DOUBLE_SIZE,
  ESC_NORMAL_SIZE,
  LF,
  ESC_FEED_LINES,
  ESC_PARTIAL_CUT,
  LINE_WIDTH,
  encodeText,
  dashedLine,
  twoColumnLine,
  normalizeText,
  centerText,
} from './commands';
import { generateQrCode } from './qrGenerator';

export function buildComanda(data: ComandaRequest, station?: string): Buffer {
  const parts: Buffer[] = [];

  const text = (s: string) => encodeText(normalizeText(s));
  const line = (s: string) => Buffer.concat([text(s), LF]);

  // Inicializar impresora
  parts.push(ESC_INIT);

  // ── Header ──
  parts.push(ESC_ALIGN_CENTER);

  // Indicar COPIA en grande si es reimpresion
  if (data.isCopy) {
    parts.push(ESC_DOUBLE_SIZE);
    parts.push(ESC_BOLD_ON);
    parts.push(line('*** COPIA ***'));
    parts.push(ESC_NORMAL_SIZE);
    parts.push(ESC_BOLD_OFF);
  }

  parts.push(ESC_DOUBLE_SIZE);
  parts.push(ESC_BOLD_ON);
  // Si se especifica estación, mostrarla en el título
  const title = station ? `COMANDA - ${station}` : 'COMANDA';
  parts.push(line(title));
  parts.push(ESC_NORMAL_SIZE);
  parts.push(ESC_BOLD_OFF);

  if (data.table) {
    parts.push(ESC_BOLD_ON);
    parts.push(line(normalizeText(`Mesa: ${data.table}`)));
    parts.push(ESC_BOLD_OFF);
  } else {
    parts.push(line(normalizeText(data.orderType)));
  }

  parts.push(ESC_ALIGN_LEFT);
  parts.push(dashedLine());
  parts.push(LF);

  // ── Info orden ──
  parts.push(line(twoColumnLine('Orden:', `#${data.orderNumber}`)));
  parts.push(line(twoColumnLine('Hora:', data.time)));
  if (data.waiter) {
    parts.push(line(twoColumnLine('Mesonero:', normalizeText(data.waiter))));
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Items (sin precios) ──
  for (const item of data.items) {
    const itemName = normalizeText(item.name);
    const qtyPrefix = `${item.quantity}x `;
    const maxLen = LINE_WIDTH - qtyPrefix.length;
    const truncName = itemName.length > maxLen ? itemName.substring(0, maxLen) : itemName;
    parts.push(ESC_BOLD_ON);
    parts.push(line(qtyPrefix + truncName));
    parts.push(ESC_BOLD_OFF);

    if (item.notes) {
      const notesLine = `   ${normalizeText(item.notes)}`;
      parts.push(line(notesLine.substring(0, LINE_WIDTH)));
    }
  }

  // ── Comentario de la orden ──
  if (data.comment) {
    parts.push(dashedLine());
    parts.push(LF);
    parts.push(ESC_BOLD_ON);
    parts.push(line('NOTA:'));
    parts.push(ESC_BOLD_OFF);
    const commentText = normalizeText(data.comment);
    // Dividir en líneas si es muy largo
    for (let i = 0; i < commentText.length; i += LINE_WIDTH) {
      parts.push(line(commentText.substring(i, i + LINE_WIDTH)));
    }
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Footer ──
  parts.push(ESC_ALIGN_CENTER);
  parts.push(line(centerText(`${data.date}  ${data.time}`)));
  parts.push(ESC_ALIGN_LEFT);

  // Feed y corte parcial
  parts.push(ESC_FEED_LINES(3));
  parts.push(ESC_PARTIAL_CUT);

  return Buffer.concat(parts);
}

export function buildCajaSummary(data: ComandaRequest): Buffer {
  const parts: Buffer[] = [];

  const text = (s: string) => encodeText(normalizeText(s));
  const line = (s: string) => Buffer.concat([text(s), LF]);

  parts.push(ESC_INIT);

  // ── Header ──
  parts.push(ESC_ALIGN_CENTER);
  parts.push(ESC_BOLD_ON);
  parts.push(line('** RESUMEN - CAJA **'));
  parts.push(ESC_BOLD_OFF);
  parts.push(ESC_ALIGN_LEFT);
  parts.push(dashedLine());
  parts.push(LF);

  parts.push(line(twoColumnLine('Orden:', `#${data.orderNumber}`)));
  parts.push(line(twoColumnLine('Hora:', data.time)));
  if (data.table) {
    parts.push(line(twoColumnLine('Mesa:', normalizeText(data.table))));
  } else {
    parts.push(line(twoColumnLine('Tipo:', normalizeText(data.orderType))));
  }
  if (data.waiter) {
    parts.push(line(twoColumnLine('Mesonero:', normalizeText(data.waiter))));
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Items (sin precios) ──
  for (const item of data.items) {
    const itemName = normalizeText(item.name);
    const qtyPrefix = `${item.quantity}x `;
    const maxLen = LINE_WIDTH - qtyPrefix.length;
    const truncName = itemName.length > maxLen ? itemName.substring(0, maxLen) : itemName;
    parts.push(line(qtyPrefix + truncName));
  }

  // ── Comentario de la orden ──
  if (data.comment) {
    parts.push(dashedLine());
    parts.push(LF);
    parts.push(ESC_BOLD_ON);
    parts.push(line('NOTA:'));
    parts.push(ESC_BOLD_OFF);
    const commentText = normalizeText(data.comment);
    for (let i = 0; i < commentText.length; i += LINE_WIDTH) {
      parts.push(line(commentText.substring(i, i + LINE_WIDTH)));
    }
  }

  parts.push(dashedLine());
  parts.push(LF);

  parts.push(ESC_ALIGN_CENTER);
  parts.push(line(centerText(`${data.date}  ${data.time}`)));
  parts.push(ESC_ALIGN_LEFT);

  parts.push(ESC_FEED_LINES(3));
  parts.push(ESC_PARTIAL_CUT);

  return Buffer.concat(parts);
}

export function buildReceipt(data: PrintRequest): Buffer {
  const parts: Buffer[] = [];

  const text = (s: string) => encodeText(normalizeText(s));
  const line = (s: string) => Buffer.concat([text(s), LF]);

  // Initialize printer
  parts.push(ESC_INIT);

  // ── Header ──
  parts.push(ESC_ALIGN_CENTER);
  parts.push(ESC_DOUBLE_SIZE);
  parts.push(ESC_BOLD_ON);
  parts.push(line(normalizeText(data.businessName)));
  parts.push(ESC_NORMAL_SIZE);
  parts.push(ESC_BOLD_OFF);

  if (data.businessSubtitle) {
    parts.push(line(normalizeText(data.businessSubtitle)));
  }

  parts.push(line(normalizeText(data.address)));
  parts.push(line(`Tel: ${data.phone}`));
  parts.push(ESC_BOLD_ON);
  parts.push(line(`RIF: ${data.rif}`));
  parts.push(ESC_BOLD_OFF);
  parts.push(ESC_ALIGN_LEFT);

  // ── Separator ──
  parts.push(dashedLine());
  parts.push(LF);

  // ── Order Info ──
  parts.push(line(twoColumnLine('Orden:', `#${data.orderNumber}`)));
  parts.push(line(twoColumnLine('Fecha:', data.date)));
  parts.push(line(twoColumnLine('Hora:', data.time)));

  if (data.table) {
    parts.push(line(twoColumnLine('Mesa:', data.table)));
  }

  if (data.orderType) {
    parts.push(line(twoColumnLine('Tipo:', normalizeText(data.orderType))));
  }

  // ── Cliente ──
  if (data.customerName || data.customerRif) {
    parts.push(dashedLine());
    parts.push(LF);
    if (data.customerName) {
      parts.push(line(twoColumnLine('Cliente:', normalizeText(data.customerName))));
    }
    if (data.customerRif) {
      parts.push(line(twoColumnLine('RIF:', data.customerRif)));
    }
  }

  // ── Separator ──
  parts.push(dashedLine());
  parts.push(LF);

  // ── Products ──
  parts.push(ESC_BOLD_ON);
  parts.push(line('PRODUCTOS:'));
  parts.push(ESC_BOLD_OFF);

  for (const item of data.items) {
    const itemName = normalizeText(item.name);
    const qtyPrefix = `${item.quantity}x `;
    const priceStr = `$${item.total.toFixed(2)}`;

    // First line: quantity x name ... price
    const nameMaxLen = LINE_WIDTH - qtyPrefix.length - priceStr.length - 1;
    const truncName =
      itemName.length > nameMaxLen
        ? itemName.substring(0, nameMaxLen)
        : itemName;
    const fullLeft = qtyPrefix + truncName;
    parts.push(line(twoColumnLine(fullLeft, priceStr)));

    // Second line: unit price (indented)
    if (item.quantity > 1) {
      parts.push(line(`   @ $${item.unitPrice.toFixed(2)} c/u`));
    }
  }

  // ── Separator ──
  parts.push(dashedLine());
  parts.push(LF);

  // ── Totals ──
  parts.push(
    line(twoColumnLine('Subtotal:', `$${data.subtotal.toFixed(2)}`)),
  );

  if (data.serviceCharge && data.serviceCharge > 0) {
    parts.push(
      line(twoColumnLine('Servicio (10%):', `$${data.serviceCharge.toFixed(2)}`)),
    );
  }

  if (data.tip && data.tip > 0) {
    parts.push(
      line(twoColumnLine('Propina:', `$${data.tip.toFixed(2)}`)),
    );
  }

  if (data.tax > 0) {
    const taxLabel = data.taxLabel || 'IVA (16%)';
    parts.push(
      line(twoColumnLine(`${normalizeText(taxLabel)}:`, `$${data.tax.toFixed(2)}`)),
    );
  }

  parts.push(dashedLine());
  parts.push(LF);

  // Total in bold + larger
  parts.push(ESC_BOLD_ON);
  const currency = data.currency || 'USD';
  parts.push(
    line(twoColumnLine('TOTAL:', `$${data.total.toFixed(2)} ${currency}`)),
  );

  if (data.totalBs && data.totalBs > 0) {
    parts.push(
      line(twoColumnLine('TOTAL Bs:', `Bs ${data.totalBs.toFixed(2)}`)),
    );
  }
  parts.push(ESC_BOLD_OFF);

  if (data.bcvRate && data.bcvRate > 0) {
    parts.push(
      line(twoColumnLine('Tasa BCV:', `Bs ${data.bcvRate.toFixed(2)}`)),
    );
  }

  // ── Separator ──
  parts.push(dashedLine());
  parts.push(LF);

  // ── Payments ──
  if (data.payments.length > 0) {
    parts.push(ESC_BOLD_ON);
    parts.push(line('PAGOS:'));
    parts.push(ESC_BOLD_OFF);

    for (const payment of data.payments) {
      parts.push(
        line(
          twoColumnLine(
            normalizeText(payment.methodLabel),
            `$${payment.amount.toFixed(2)}`,
          ),
        ),
      );
    }

    parts.push(dashedLine());
    parts.push(LF);
  }

  // ── QR Code (optional) ──
  if (data.qrData) {
    parts.push(ESC_ALIGN_CENTER);
    parts.push(ESC_BOLD_ON);
    parts.push(line('PAGO MOVIL:'));
    parts.push(ESC_BOLD_OFF);
    parts.push(generateQrCode(data.qrData, 4));
    parts.push(LF);
    parts.push(line('BNC - Banco Nacional de Credito'));
    parts.push(line('Tel: 0412-8846470'));
    parts.push(line('CI: V-15368363'));
    parts.push(ESC_ALIGN_LEFT);
    parts.push(dashedLine());
    parts.push(LF);
  }

  // ── Footer ──
  parts.push(ESC_ALIGN_CENTER);
  const footerMsg =
    data.footerMessage || 'Gracias por su preferencia!';
  parts.push(ESC_BOLD_ON);
  parts.push(line(normalizeText(footerMsg)));
  parts.push(ESC_BOLD_OFF);

  parts.push(line(`${data.date} ${data.time}`));
  parts.push(LF);

  const brand = data.footerBrand || 'Arena Restobar POS';
  parts.push(line(normalizeText(brand)));
  parts.push(line('www.arenarestobar.com'));
  parts.push(ESC_ALIGN_LEFT);

  // Feed and cut
  parts.push(ESC_FEED_LINES(4));
  parts.push(ESC_PARTIAL_CUT);

  return Buffer.concat(parts);
}

export function buildPrecuenta(data: PrecuentaRequest): Buffer {
  const parts: Buffer[] = [];

  const text = (s: string) => encodeText(normalizeText(s));
  const line = (s: string) => Buffer.concat([text(s), LF]);

  parts.push(ESC_INIT);

  // ── Header ──
  parts.push(ESC_ALIGN_CENTER);
  parts.push(ESC_DOUBLE_SIZE);
  parts.push(ESC_BOLD_ON);
  parts.push(line('PRECUENTA'));
  parts.push(ESC_NORMAL_SIZE);
  parts.push(ESC_BOLD_OFF);
  parts.push(line(normalizeText(data.businessName)));
  parts.push(ESC_ALIGN_LEFT);

  parts.push(dashedLine());
  parts.push(LF);

  // ── Info orden ──
  parts.push(line(twoColumnLine('Orden:', `#${data.orderNumber}`)));
  parts.push(line(twoColumnLine('Fecha:', data.date)));
  parts.push(line(twoColumnLine('Hora:', data.time)));
  if (data.table) {
    parts.push(line(twoColumnLine('Mesa:', normalizeText(data.table))));
  }
  if (data.waiter) {
    parts.push(line(twoColumnLine('Mesonero:', normalizeText(data.waiter))));
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Items con precios ──
  for (const item of data.items) {
    const itemName = normalizeText(item.name);
    const qtyPrefix = `${item.quantity}x `;
    const priceStr = `$${item.total.toFixed(2)}`;
    const nameMaxLen = LINE_WIDTH - qtyPrefix.length - priceStr.length - 1;
    const truncName = itemName.length > nameMaxLen
      ? itemName.substring(0, nameMaxLen)
      : itemName;
    const fullLeft = qtyPrefix + truncName;
    parts.push(line(twoColumnLine(fullLeft, priceStr)));

    if (item.quantity > 1) {
      parts.push(line(`   @ $${item.unitPrice.toFixed(2)} c/u`));
    }
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Totales ──
  parts.push(line(twoColumnLine('Subtotal:', `$${data.subtotal.toFixed(2)}`)));

  if (data.serviceCharge && data.serviceCharge > 0) {
    parts.push(line(twoColumnLine('Servicio (10%):', `$${data.serviceCharge.toFixed(2)}`)));
  }

  parts.push(dashedLine());
  parts.push(LF);

  const currency = data.currency || 'USD';
  parts.push(ESC_BOLD_ON);
  parts.push(line(twoColumnLine('TOTAL:', `$${data.total.toFixed(2)} ${currency}`)));

  if (data.totalBs && data.totalBs > 0) {
    parts.push(line(twoColumnLine('TOTAL Bs:', `Bs ${data.totalBs.toFixed(2)}`)));
  }
  parts.push(ESC_BOLD_OFF);

  if (data.bcvRate && data.bcvRate > 0) {
    parts.push(line(twoColumnLine('Tasa BCV:', `Bs ${data.bcvRate.toFixed(2)}`)));
  }

  parts.push(dashedLine());
  parts.push(LF);

  // ── Footer ──
  parts.push(ESC_ALIGN_CENTER);
  parts.push(ESC_BOLD_ON);
  parts.push(line('*** NO ES FACTURA ***'));
  parts.push(ESC_BOLD_OFF);
  parts.push(line(centerText(`${data.date}  ${data.time}`)));
  parts.push(ESC_ALIGN_LEFT);

  parts.push(ESC_FEED_LINES(3));
  parts.push(ESC_PARTIAL_CUT);

  return Buffer.concat(parts);
}

// ── Ticket de ronda para pack products (tobos, cajas) ──
export function buildRondaTicket(data: RondaRequest): Buffer {
  const parts: Buffer[] = [];
  const text = (s: string) => encodeText(normalizeText(s));
  const line = (s: string) => Buffer.concat([text(s), LF]);

  parts.push(ESC_INIT);
  parts.push(ESC_ALIGN_CENTER);

  parts.push(ESC_BOLD_ON);
  parts.push(line('ARENA RESTOBAR'));
  parts.push(ESC_BOLD_OFF);

  parts.push(ESC_DOUBLE_SIZE);
  parts.push(ESC_BOLD_ON);
  parts.push(line(`RONDA #${data.rondaNum}`));
  parts.push(ESC_NORMAL_SIZE);
  parts.push(ESC_BOLD_OFF);

  parts.push(dashedLine());
  parts.push(ESC_ALIGN_LEFT);

  const mesa = data.tableName ?? 'Sin mesa';
  parts.push(line(twoColumnLine('Mesa:', mesa)));
  parts.push(line(twoColumnLine('Producto:', data.productName)));

  if (data.bartenderName) {
    parts.push(line(twoColumnLine('Bartender:', data.bartenderName)));
  }

  parts.push(dashedLine());

  parts.push(ESC_BOLD_ON);
  parts.push(line(twoColumnLine('Esta ronda:', `${data.unitsThisRound} cerv.`)));
  parts.push(ESC_BOLD_OFF);

  parts.push(line(twoColumnLine('Entregadas:', `${data.totalDelivered} / ${data.totalUnits}`)));

  const pending = data.totalUnits - data.totalDelivered;
  parts.push(line(twoColumnLine('Pendientes:', `${pending} / ${data.totalUnits}`)));

  parts.push(dashedLine());
  parts.push(ESC_ALIGN_CENTER);
  parts.push(line(centerText(`Orden #${data.orderNumber}  ${data.time}`)));

  parts.push(ESC_FEED_LINES(3));
  parts.push(ESC_PARTIAL_CUT);

  return Buffer.concat(parts);
}
