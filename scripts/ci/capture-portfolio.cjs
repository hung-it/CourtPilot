const assert = require('node:assert/strict');
const path = require('node:path');
const { mkdir, mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { chromium } = require('playwright');

const customerOrigin = 'http://127.0.0.1:58097';
const adminOrigin = 'http://127.0.0.1:58098';
const monitoringOrigin = 'http://127.0.0.1:58096';
const output = path.resolve('backend/target/portfolio');
const fixture = JSON.parse(process.env.BCM_PORTFOLIO_FIXTURE || '{}');

async function caption(page, text, seconds) {
  await page.evaluate(value => {
    document.getElementById('demo-caption')?.remove();
    const node = document.createElement('aside');
    node.id = 'demo-caption';
    node.style.cssText = 'position:fixed;bottom:24px;left:9%;right:9%;z-index:99999;padding:16px 20px;'
      + 'background:#032738;color:#fff;font:600 20px/1.5 system-ui;border-radius:12px;box-shadow:0 6px 24px #0006';
    node.textContent = value;
    document.body.append(node);
  }, text);
  // Deliberate reading time for captions in the exported demo.
  await page.waitForTimeout(seconds * 1000);
  await page.locator('#demo-caption').evaluate(node => node.remove());
}

async function main() {
  assert(fixture.booking && fixture.checkoutBookingId, 'Run through the isolated Compose smoke');
  await mkdir(output, { recursive: true });
  const scratch = await mkdtemp(path.join(tmpdir(), 'courtpilot-recording-'));
  const browser = await chromium.launch({ headless: true });
  try {
    const viewport = { width: 1366, height: 768 };
    const context = await browser.newContext({ viewport, recordVideo: { dir: scratch, size: viewport } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);

    async function login(origin, email) {
      const response = await context.request.post(origin + '/api/auth/login', { data: { email, password: 'Demo@123' } });
      assert.equal(response.status(), 200);
      return (await response.json()).data;
    }
    const customer = await login(customerOrigin, 'customer1@bcm.test');
    const admin = await login(adminOrigin, 'admin@bcm.test');
    await context.addInitScript(({ customer, admin }) => {
      if (location.port === '58097') {
        sessionStorage.setItem('bcm.accessToken', customer.accessToken);
        sessionStorage.setItem('bcm.user', JSON.stringify(customer.user));
      } else if (location.port === '58098') {
        sessionStorage.setItem('bcm-session', JSON.stringify(admin));
      }
    }, { customer, admin });

    await page.goto(customerOrigin + '/courts');
    await page.locator('.customer-court-card').first().waitFor();
    await page.screenshot({ path: path.join(output, '01-customer-courts.png') });
    await caption(page, 'CourtPilot · The customer selects a branch, court and time slot. Java and PostgreSQL enforce availability for every booking.', 40);

    const attempts = await Promise.all([1, 2].map(() => context.request.post(customerOrigin + '/api/bookings', {
      data: fixture.booking,
      headers: { Authorization: `Bearer ${customer.accessToken}` },
    })));
    assert.deepEqual(attempts.map(response => response.status()).sort(), [201, 409]);
    const winner = await attempts.find(response => response.status() === 201).json();
    await page.goto(customerOrigin + '/my-bookings');
    await page.getByRole('heading', { name: 'Lịch đặt của tôi' }).waitFor();
    await page.locator('.history-card').filter({ hasText: winner.data.bookingId.slice(0, 8) }).waitFor();
    await page.screenshot({ path: path.join(output, '02-booking-history.png') });
    await caption(page, `Two concurrent requests just targeted the same slot. PostgreSQL committed one booking (${winner.data.bookingId.slice(0, 8)}) and the other request returned HTTP 409.`, 42);

    await page.goto(adminOrigin + '/?tab=pos');
    await page.getByRole('radio', { name: 'Khách thuê sân' }).check();
    await page.getByLabel('Mã đơn đặt sân (UUID)', { exact: true }).fill(fixture.checkoutBookingId);
    const [quote, preview] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/pos/quote')),
      page.waitForResponse(response => response.url().endsWith(`/api/checkout/${fixture.checkoutBookingId}`)),
      page.locator('.pos-product-card').filter({ hasText: 'Nước suối 500ml' })
        .getByRole('button', { name: 'Thêm +', exact: true }).click(),
    ]);
    assert.equal(quote.status(), 200, 'POS quote returned an unexpected HTTP status');
    assert.equal(preview.status(), 200, 'Checkout preview returned an unexpected HTTP status');
    await page.locator('.pos-combined-bill').waitFor();
    await caption(page, 'The cashier adds a product to a paid court booking. The linked POS draft deducts goods once and carries the quoted price to the checkout bill.', 32);
    const [sale] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith('/api/pos/sales')
        && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Thêm hàng & xem bill gộp', exact: true }).click(),
    ]);
    assert.equal(sale.status(), 201);
    const bill = page.getByRole('region', { name: 'Chi tiết thanh toán trả sân' });
    await bill.getByText('TỔNG BILL SAU GIẢM:', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, '03-pos-checkout-bill.png') });
    await caption(page, 'Checkout opens the combined bill automatically. Previously received court fees are credited. The cashier sees the outstanding amount and confirms it separately.', 39);

    let target;
    for (let i = 0; i < 10; i += 1) {
      const response = await context.request.get(monitoringOrigin + '/api/v1/targets');
      assert.equal(response.status(), 200);
      target = (await response.json()).data.activeTargets.find(row => row.labels.job === 'courtpilot');
      if (target?.health === 'up') break;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    assert.equal(target?.health, 'up', `Prometheus target: ${target?.lastError || 'scrape not ready'}`);
    await page.goto(monitoringOrigin + '/targets');
    await page.getByText('courtpilot', { exact: true }).first().waitFor();
    await page.screenshot({ path: path.join(output, '04-monitoring-target.png') });
    await caption(page, 'Prometheus scrapes the private management port. CI verifies the database readiness drill, concurrency and receipt invariants. This run uses synthetic data.', 35);

    const recording = page.video();
    await context.close();
    await recording.saveAs(path.join(output, 'courtpilot-demo.webm'));
  } finally {
    await browser.close();
    await rm(scratch, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
