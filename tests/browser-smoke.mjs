// Standalone-preview smoke test (not an extension API test).
// npm install --no-save playwright && npx playwright install chromium
// In another terminal: python3 -m http.server 8000
// Then: node tests/browser-smoke.mjs
// Optionally set PLAYWRIGHT_MODULE to an absolute module path and CHROMIUM_PATH
// to a locally installed browser executable.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.env.BETTERTAB_URL || 'http://127.0.0.1:8000/newtab.html');
  await page.waitForSelector('#settingsBody .s-head', { state: 'attached' });
  await page.locator('#settingsBtn').click();
  await page.locator('#showAdvanced').check();
  await page.locator('.s-section[data-id="data"] .s-head').click();
  const input = page.locator('.s-section[data-id="data"] input[type=file]');
  const upload = (data) => input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
  const state = { profiles: [{ id: 'home' }] };
  await upload({ state, notes: { list: [{ id: 'broken' }] } });
  await page.waitForSelector('.ui-pop[open]');
  assert.equal(await page.locator('.ui-pop h3').innerText(), 'Can’t import this file');
  await page.locator('.ui-pop .ui-ok').click();
  const before = await page.evaluate(() => localStorage.getItem('state'));
  const good = { state, notes: { list: [{ id: 'a', title: 'Demo', body: 'Text' }] } };
  await upload(good);
  await page.waitForSelector('.ui-pop[open]');
  assert.equal(await page.locator('.ui-pop h3').innerText(), 'Restore backup?');
  await page.locator('.ui-pop .ui-cancel').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('state')), before);
  await upload(good);
  await page.waitForSelector('.ui-pop[open]');
  await page.locator('.ui-pop .ui-ok').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('notes') || '{}').list?.[0]?.title === 'Demo');
  await page.waitForSelector('#settingsBody .s-head', { state: 'attached' });
  assert.deepEqual(errors, []);
  console.log('Browser smoke test passed: invalid import, cancellation, and confirmed restore.');
} finally {
  await browser.close();
}
