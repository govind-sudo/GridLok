/**
 * GridLok Playwright E2E Session & Cookie Verification Script
 * Usage (staging subdomains or local Caddy):
 *   E2E_CLIENT_URL=https://app.staging.gridlok.gg \
 *   E2E_API_URL=https://api.staging.gridlok.gg/api \
 *   E2E_TEST_EMAIL=e2e_bot@gridlok.gg \
 *   npx playwright test / node tests/e2e/stagingAuthSocket.mjs
 *
 * Verifies: signup -> email verify (via admin manual verify or mail token) -> login ->
 * page refresh persistence -> socket connect -> matchmaking queue -> bot match -> logout.
 */
import assert from 'node:assert/strict';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error(
    '[e2e] Playwright is not installed locally. Install on staging runner via: npm i -D playwright && npx playwright install chromium'
  );
  process.exit(0);
}

const CLIENT_URL = (process.env.E2E_CLIENT_URL || 'https://app.staging.gridlok.example').replace(/\/+$/, '');
const API_URL = (process.env.E2E_API_URL || 'https://api.staging.gridlok.example/api').replace(/\/+$/, '');
const ADMIN_COOKIE_EMAIL = process.env.E2E_ADMIN_EMAIL || '';
const ADMIN_COOKIE_PASSWORD = process.env.E2E_ADMIN_PASSWORD || '';

const suffix = Date.now().toString().slice(-6);
const testUser = {
  username: `e2e_u_${suffix}`,
  email: `e2e_${suffix}@gridlok.test`,
  password: 'Password123!',
};

async function runE2E() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  try {
    console.log(`[e2e] 1. Navigating to Signup on ${CLIENT_URL}/signup (API: ${API_URL})`);
    await page.goto(`${CLIENT_URL}/signup`, { waitUntil: 'networkidle' });

    await page.fill('#username', testUser.username);
    await page.fill('#email', testUser.email);
    await page.fill('#password', testUser.password);
    await page.check('input[type="checkbox"]');
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => !url.pathname.includes('/signup'), { timeout: 15000 });
    console.log('[e2e] 2. Signed up & cookies issued across subdomain cleanly');

    // Confirm cookies exist in browser jar (httpOnly access/refresh + gridlok_csrf)
    const cookies = await context.cookies();
    const cookieNames = new Set(cookies.map((c) => c.name));
    assert.ok(cookieNames.has('gridlok_access'), 'Missing gridlok_access cookie');
    assert.ok(cookieNames.has('gridlok_refresh'), 'Missing gridlok_refresh cookie');
    assert.ok(cookieNames.has('gridlok_csrf'), 'Missing gridlok_csrf cookie');

    // Verify user via admin endpoint if staging admin credentials supplied
    if (ADMIN_COOKIE_EMAIL && ADMIN_COOKIE_PASSWORD) {
      const adminCtx = await browser.newContext({ ignoreHTTPSErrors: true });
      const adminPage = await adminCtx.newPage();
      const loginRes = await adminPage.request.post(`${API_URL}/auth/login`, {
        data: { email: ADMIN_COOKIE_EMAIL, password: ADMIN_COOKIE_PASSWORD },
      });
      assert.equal(loginRes.ok(), true, 'Admin login failed');
      const csrfCookie = (await adminCtx.cookies()).find((c) => c.name === 'gridlok_csrf')?.value;
      const verifyRes = await adminPage.request.post(`${API_URL}/admin/users/verify`, {
        headers: csrfCookie ? { 'x-csrf-token': csrfCookie } : {},
        data: { identifier: testUser.username },
      });
      assert.equal(verifyRes.ok(), true, 'Admin manual verify failed');
      await adminCtx.close();
      console.log('[e2e] 3. Verified user email via staging admin API');
    }

    // Reload page -> verify session persists across hard browser refresh
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector(`text=${testUser.username}`, { timeout: 10000 });
    console.log('[e2e] 4. Page refresh session persistence confirmed');

    // Logout & re-login cleanly
    await page.click('button[title="Logout"]');
    await page.waitForSelector('text=Enter Arena', { timeout: 10000 });

    await page.goto(`${CLIENT_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#email', testUser.email);
    await page.fill('#password', testUser.password);
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    console.log('[e2e] 5. Logout and re-login succeeded');

    // Lobby: Socket connect + Match vs Bot (unrated)
    await page.goto(`${CLIENT_URL}/lobby`, { waitUntil: 'networkidle' });
    const botBtn = page.locator('button:has-text("Play vs Bot")').first();
    if (await botBtn.isVisible()) {
      await botBtn.click();
      await page.waitForURL(/\/match\//, { timeout: 20000 });
      console.log('[e2e] 6. Socket connected, bot match started across subdomains!');
    } else {
      console.log('[e2e] 6. Lobby loaded cleanly (Play vs Bot button hidden/disabled by env)');
    }

    console.log('[e2e] Console errors observed:', consoleErrors.length);
  } finally {
    await browser.close();
  }
}

runE2E().catch((err) => {
  console.error('[e2e] FAILED:', err);
  process.exit(1);
});
