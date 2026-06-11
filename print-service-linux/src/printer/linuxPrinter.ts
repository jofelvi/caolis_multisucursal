import { execFile } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * Envia datos ESC/POS crudos a una impresora en Linux usando CUPS (comando lp).
 * Requiere que la impresora esté configurada en CUPS.
 * Instalar: sudo apt install cups
 * Configurar impresora: sudo lpadmin -p POS-58 -E -v usb://... -m raw
 */
export function sendRawToPrinter(
  printerName: string,
  data: Buffer,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tempFile = path.join(os.tmpdir(), `receipt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.bin`);

    fs.writeFileSync(tempFile, data);

    // lp -d <printer> -o raw <file>
    execFile(
      'lp',
      ['-d', printerName, '-o', 'raw', tempFile],
      { timeout: 15000 },
      (error, stdout, stderr) => {
        // Limpiar archivo temporal
        try {
          fs.unlinkSync(tempFile);
        } catch {
          // ignorar errores de limpieza
        }

        if (error) {
          console.error('[Printer] lp error:', stderr || error.message);
          reject(new Error(`Print failed: ${stderr || error.message}`));
          return;
        }

        console.log('[Printer] Print successful:', stdout.trim());
        resolve();
      },
    );
  });
}

/**
 * Lista las impresoras configuradas en CUPS.
 */
export function listPrinters(): Promise<string[]> {
  return new Promise((resolve) => {
    execFile(
      'lpstat',
      ['-p', '-d'],
      { timeout: 5000 },
      (error, stdout) => {
        if (error) {
          resolve([]);
          return;
        }

        const printers: string[] = [];
        const lines = stdout.split('\n');
        for (const line of lines) {
          // Formato: "printer POS-58 is idle. ..."
          const match = line.match(/^printer\s+(\S+)\s+/);
          if (match) {
            printers.push(match[1]);
          }
        }
        resolve(printers);
      },
    );
  });
}
