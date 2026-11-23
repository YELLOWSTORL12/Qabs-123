const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

const base = process.env.STAGING_BASE_URL || 'https://staging.qabs1.store';
const parsedBase = new URL(base);
if (parsedBase.protocol !== 'https:' || parsedBase.hostname !== 'staging.qabs1.store') {
  throw new Error('Browser smoke is restricted to https://staging.qabs1.store; refusing any other host.');
}

async function verifyViewport(browser, label, contextOptions) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  const health = await context.request.get(base + '/health');
  assert.equal(health.status(), 200, label + ': health status');
  const healthBody = await health.json();
  assert.equal(healthBody.environment, 'staging', label + ': environment');
  assert.equal(healthBody.worker, 'qabs-isolated-staging-worker-staging', label + ': worker identity');

  const response = await page.goto(base + '/studio/formation', { waitUntil: 'networkidle', timeout: 60000 });
  assert.ok(response, label + ': page response exists');
  assert.equal(response.status(), 200, label + ': formation page status');
  assert.equal(new URL(page.url()).host, 'staging.qabs1.store', label + ': no cross-host redirect');
  assert.match(await page.title(), /تأسيس الشركات الأمريكية/);
  assert.match(await page.locator('h1').first().innerText(), /شركتك الأمريكية/);
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  const csrfCookie = (await context.cookies(base)).find(cookie => cookie.name === '__Host-qabs_csrf');
  assert.ok(csrfCookie, label + ': CSRF cookie is present in browser context');
  assert.equal(csrfCookie.path, '/', label + ': CSRF cookie path');
  assert.equal(csrfCookie.secure, true, label + ': CSRF cookie is Secure');
  assert.equal(csrfCookie.sameSite, 'Strict', label + ': CSRF cookie SameSite');
  assert.match(response.headers()['content-security-policy'] || '', /connect-src 'self'/);

  const css = await context.request.get(base + '/studio/formation.css');
  const js = await context.request.get(base + '/studio/formation.js');
  assert.equal(css.status(), 200, label + ': CSS status');
  assert.equal(js.status(), 200, label + ': JS status');
  assert.match(css.headers()['content-type'] || '', /text\/css/);
  assert.match(js.headers()['content-type'] || '', /javascript/);

  const layout = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    saveDisabled: document.querySelector('#saveDetails')?.disabled,
    passportDisabled: document.querySelector('#uploadPassport')?.disabled,
    addressDisabled: document.querySelector('#uploadAddress')?.disabled
  }));
  assert.ok(layout.document <= layout.viewport + 2, label + ': no horizontal page overflow ' + JSON.stringify(layout));
  assert.equal(layout.saveDisabled, true, label + ': private details remain disabled');
  assert.equal(layout.passportDisabled, true, label + ': private document upload remains disabled');
  assert.equal(layout.addressDisabled, true, label + ': private document upload remains disabled');
  assert.deepEqual(pageErrors, [], label + ': no uncaught browser errors');
  await context.close();
  return { label, layout };
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const desktop = await verifyViewport(browser, 'desktop', { viewport: { width: 1440, height: 1000 } });
    const mobile = await verifyViewport(browser, 'mobile', { ...devices['iPhone 13'] });
    process.stdout.write(JSON.stringify({ success: true, desktop, mobile }) + '\n');
  } finally {
    await browser.close();
  }
})().catch(error => {
  process.stderr.write((error && error.stack) || String(error));
  process.exitCode = 1;
});
