// ESC/POS command constants for POS-58 thermal printer (58mm, 32 chars/line)
export const LINE_WIDTH = 32;

// Printer initialization
export const ESC_INIT = Buffer.from([0x1b, 0x40]); // Initialize printer

// Text formatting
export const ESC_BOLD_ON = Buffer.from([0x1b, 0x45, 0x01]);
export const ESC_BOLD_OFF = Buffer.from([0x1b, 0x45, 0x00]);

// Text alignment
export const ESC_ALIGN_LEFT = Buffer.from([0x1b, 0x61, 0x00]);
export const ESC_ALIGN_CENTER = Buffer.from([0x1b, 0x61, 0x01]);
export const ESC_ALIGN_RIGHT = Buffer.from([0x1b, 0x61, 0x02]);

// Text size
export const ESC_DOUBLE_WIDTH = Buffer.from([0x1d, 0x21, 0x10]); // Double width
export const ESC_DOUBLE_HEIGHT = Buffer.from([0x1d, 0x21, 0x01]); // Double height
export const ESC_DOUBLE_SIZE = Buffer.from([0x1d, 0x21, 0x11]); // Double width + height
export const ESC_NORMAL_SIZE = Buffer.from([0x1d, 0x21, 0x00]); // Normal size

// Line feed and cut
export const LF = Buffer.from([0x0a]); // Line feed
export const ESC_FEED_LINES = (n: number) => Buffer.from([0x1b, 0x64, n]); // Feed n lines
export const ESC_CUT = Buffer.from([0x1d, 0x56, 0x00]); // Full cut
export const ESC_PARTIAL_CUT = Buffer.from([0x1d, 0x56, 0x01]); // Partial cut

// QR Code commands (GS ( k)
export const qrCodeCommands = {
  // Set QR model (Model 2)
  setModel: Buffer.from([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),

  // Set QR size (module size 4)
  setSize: (size: number) =>
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, size]),

  // Set error correction level (L=48, M=49, Q=50, H=51)
  setErrorCorrection: (level: number) =>
    Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, level]),

  // Store QR data - requires calculating data length
  storeData: (data: string): Buffer => {
    const dataBytes = Buffer.from(data, 'utf-8');
    const storeLen = dataBytes.length + 3;
    const pL = storeLen & 0xff;
    const pH = (storeLen >> 8) & 0xff;
    return Buffer.concat([
      Buffer.from([0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]),
      dataBytes,
    ]);
  },

  // Print stored QR
  print: Buffer.from([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30]),
};

// Helper to encode text as CP437/Latin for thermal printers
export function encodeText(text: string): Buffer {
  return Buffer.from(text, 'latin1');
}

// Helper to create a dashed separator line
export function dashedLine(): Buffer {
  return encodeText('-'.repeat(LINE_WIDTH));
}

// Helper to pad/format a two-column line (left-aligned label, right-aligned value)
export function twoColumnLine(left: string, right: string): string {
  const maxLeft = LINE_WIDTH - right.length - 1;
  const truncLeft = left.length > maxLeft ? left.substring(0, maxLeft) : left;
  const padding = LINE_WIDTH - truncLeft.length - right.length;
  return truncLeft + ' '.repeat(Math.max(1, padding)) + right;
}

// Helper to center text within LINE_WIDTH
export function centerText(text: string): string {
  if (text.length >= LINE_WIDTH) return text.substring(0, LINE_WIDTH);
  const pad = Math.floor((LINE_WIDTH - text.length) / 2);
  return ' '.repeat(pad) + text;
}

// Normalize special characters (replace accented with ASCII equivalents)
export function normalizeText(text: string): string {
  return text
    .replace(/á/g, 'a')
    .replace(/é/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó/g, 'o')
    .replace(/ú/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/Á/g, 'A')
    .replace(/É/g, 'E')
    .replace(/Í/g, 'I')
    .replace(/Ó/g, 'O')
    .replace(/Ú/g, 'U')
    .replace(/Ñ/g, 'N')
    .replace(/¡/g, '!')
    .replace(/¿/g, '?');
}
