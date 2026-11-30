const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { mkdir, writeFile } = require('node:fs/promises');

const root = path.join(__dirname, '..');
const suites = [
  'web-app/p1-business.e2e.cjs',
  'web-app/p2-business.e2e.cjs',
  'web-app/browser-flow-fixes.e2e.cjs',
  'web-admin/booking-fixes.e2e.cjs',
  'web-admin/pos-customer-mode.e2e.cjs',
  'web-admin/checkout-list.e2e.cjs',
  'web-admin/revenue-invoices.e2e.cjs',
];

function run(suite) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [suite], {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_PATH: process.env.NODE_PATH || path.join(root, '.tools/ci-browser/node_modules'),
        BCM_WEB_TEST_URL: 'http://127.0.0.1:5184',
        ADMIN_TEST_URL: 'http://127.0.0.1:5185' + (suite.includes('booking-fixes') ? '/?tab=checkout' : ''),
        CUSTOMER_TEST_URL: 'http://127.0.0.1:5184/profile',
      },
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code === 0));
  });
}

async function main() {
  const servers = [];
  const results = {};
  const target = path.join(root, 'backend/target');
  // Unmocked API traffic must never reach the application's default port.
  process.env.BCM_API_PROXY_TARGET = 'http://127.0.0.1:1';
  await mkdir(target, { recursive: true });
  try {
    for (const [app, port] of [['web-app', 5184], ['web-admin', 5185]]) {
      const appRoot = path.join(root, app);
      const vite = await import(pathToFileURL(path.join(appRoot, 'node_modules/vite/dist/node/index.js')).href);
      servers.push(await vite.preview({ root: appRoot, preview: { host: '127.0.0.1', port, strictPort: true } }));
    }
    for (const suite of suites) {
      const passed = await run(suite);
      results[suite] = passed;
      if (!passed) process.exitCode = 1;
    }
  } finally {
    await Promise.all(servers.map((server) => server.close()));
    await writeFile(path.join(target, 'browser-summary.json'), JSON.stringify(results, null, 2));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
