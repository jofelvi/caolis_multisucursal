import fs from 'fs';
import path from 'path';

const LOG_DIR  = path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'print-service.log');
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB → rota

function ts(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 23);
}

function ensureDir() {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
}

function rotate() {
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > MAX_BYTES) {
      fs.renameSync(LOG_FILE, LOG_FILE.replace('.log', `.${Date.now()}.old.log`));
    }
  } catch { /* ignore */ }
}

function writeLine(level: string, tag: string, msg: string) {
  const line = `[${ts()}] [${level}] [${tag}] ${msg}`;
  // consola siempre
  if (level === 'ERROR') {
    process.stderr.write(line + '\n');
  } else {
    process.stdout.write(line + '\n');
  }
  // archivo
  try {
    ensureDir();
    rotate();
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch { /* nunca fallar por el logger */ }
}

export const log = {
  info : (tag: string, msg: string) => writeLine('INFO ', tag, msg),
  warn : (tag: string, msg: string) => writeLine('WARN ', tag, msg),
  error: (tag: string, msg: string) => writeLine('ERROR', tag, msg),
  debug: (tag: string, msg: string) => {
    if (process.env.DEBUG_PRINT) writeLine('DEBUG', tag, msg);
  },
};

export function logFilePath(): string {
  return LOG_FILE;
}
