/**
 * Test script: Arranca NestJS, registra usuario, y testea TODOS los endpoints
 * comparando los conteos con los datos migrados de Firestore.
 *
 * Uso: node scripts/test-endpoints.js
 */
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const http = require('http');

// Import the compiled app module
const { AppModule } = require('../apps/api/dist/app.module');

function doReq(port, method, path, body, token) {
  return new Promise((resolve) => {
    const opts = {
      hostname: '127.0.0.1',
      port,
      path,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) opts.headers.Authorization = 'Bearer ' + token;

    const req = http.request(opts, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(d) });
        } catch {
          resolve({ status: res.statusCode, data: d });
        }
      });
    });
    req.on('error', (e) =>
      resolve({ status: 0, data: 'ERROR: ' + e.message }),
    );
    req.setTimeout(10000, () => {
      req.destroy();
      resolve({ status: 0, data: 'TIMEOUT' });
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  const PORT = 3005;

  console.log('Starting NestJS on port ' + PORT + '...');
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.enableCors({ origin: '*' });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true }),
  );
  await app.listen(PORT);
  console.log('Server READY on port ' + PORT);

  // 1. Register admin user
  let reg = await doReq(PORT, 'POST', '/api/auth/register', {
    name: 'Admin Test',
    email: 'admin-endpoint-test@arena.com',
    password: 'Test123!',
    role: 'admin',
  });
  let token = reg.data?.accessToken;
  if (!token) {
    // Already exists, login
    const login = await doReq(PORT, 'POST', '/api/auth/login', {
      email: 'admin-endpoint-test@arena.com',
      password: 'Test123!',
    });
    token = login.data?.accessToken;
  }

  if (!token) {
    console.error('AUTH FAILED:', reg.data);
    await app.close();
    process.exit(1);
  }
  console.log('Auth OK - token obtained\n');

  // 2. Test all endpoints
  const expected = {
    categories: 26,
    tables: 25,
    customers: 1040,
    products: 303,
    orders: 865,
    payments: 726,
    invoices: 839,
    suppliers: 8,
    employees: 7,
    'accounts-receivable': 194,
    tips: 11,
    attendance: 2,
    budgets: 4,
    'print-logs': 7,
    users: 20, // 19 from Firestore + 1 we just created
  };

  console.log(
    '══════════════════════════════════════════════════════════════',
  );
  console.log(
    '  COMPARACION FIRESTORE vs NESTJS - ENDPOINT POR ENDPOINT',
  );
  console.log(
    '══════════════════════════════════════════════════════════════',
  );
  console.log(
    '  ENDPOINT                    FIRESTORE  NESTJS   STATUS',
  );
  console.log(
    '  ──────────────────────────────────────────────────────────',
  );

  let pass = 0,
    fail = 0;
  const failures = [];

  for (const [entity, expectedCount] of Object.entries(expected)) {
    const res = await doReq(PORT, 'GET', '/api/' + entity, null, token);
    let count;
    if (Array.isArray(res.data)) {
      count = res.data.length;
    } else {
      count = 'ERR:' + res.status;
      failures.push({
        entity,
        status: res.status,
        body:
          typeof res.data === 'string'
            ? res.data.substring(0, 100)
            : JSON.stringify(res.data).substring(0, 100),
      });
    }

    const ok = count === expectedCount;
    const icon = ok ? 'PASS' : 'FAIL';
    console.log(
      '  /api/' +
        entity.padEnd(25) +
        String(expectedCount).padStart(5) +
        '    ' +
        String(count).padStart(5) +
        '    ' +
        icon,
    );
    if (ok) pass++;
    else fail++;
  }

  // 3. Test special endpoints
  console.log(
    '  ──────────────────────────────────────────────────────────',
  );

  const bcv = await doReq(PORT, 'GET', '/api/exchange/bcv-rate');
  console.log(
    '  /api/exchange/bcv-rate' +
      '       rate=' +
      bcv.data?.rate +
      ' (' +
      bcv.data?.source +
      ')   ' +
      (bcv.status === 200 ? 'PASS' : 'FAIL'),
  );

  const health = await doReq(PORT, 'GET', '/api/health');
  console.log(
    '  /api/health' +
      '                 ' +
      health.data?.status +
      '                  ' +
      (health.status === 200 ? 'PASS' : 'FAIL'),
  );

  // 4. Sample data
  console.log(
    '\n══════════════════════════════════════════════════════════════',
  );
  console.log('  SAMPLE DATA');
  console.log(
    '══════════════════════════════════════════════════════════════',
  );

  const samples = ['categories', 'products', 'orders', 'customers'];
  for (const s of samples) {
    const r = await doReq(PORT, 'GET', '/api/' + s, null, token);
    if (Array.isArray(r.data) && r.data.length > 0) {
      const item = r.data[0];
      const keys = Object.keys(item).slice(0, 6).join(', ');
      console.log(
        '  ' +
          s +
          ': ' +
          (item.name || item.customerAlias || item._id) +
          ' | keys: ' +
          keys,
      );
    }
  }

  // 5. Show failures detail
  if (failures.length > 0) {
    console.log(
      '\n══════════════════════════════════════════════════════════════',
    );
    console.log('  FAILURES DETAIL');
    console.log(
      '══════════════════════════════════════════════════════════════',
    );
    for (const f of failures) {
      console.log(
        '  ' +
          f.entity +
          ': status=' +
          f.status +
          ' body=' +
          f.body,
      );
    }
  }

  console.log(
    '\n══════════════════════════════════════════════════════════════',
  );
  console.log('  RESULTADO: ' + pass + ' PASS / ' + fail + ' FAIL');
  console.log(
    '══════════════════════════════════════════════════════════════\n',
  );

  await app.close();
  process.exit(0);
}

main().catch((e) => {
  console.error('FATAL:', e.message);
  console.error(e.stack);
  process.exit(1);
});
