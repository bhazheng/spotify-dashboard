import { test, expect, type Page } from '@playwright/test';

interface TelemetryTracker {
  consoleErrors: string[];
  pageErrors: string[];
  serverErrors: Array<{ url: string; status: number }>;
}

function attachTelemetryListeners(page: Page): TelemetryTracker {
  const tracker: TelemetryTracker = {
    consoleErrors: [],
    pageErrors: [],
    serverErrors: [],
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      tracker.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    tracker.pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      tracker.serverErrors.push({ url: res.url(), status: res.status() });
    }
  });

  return tracker;
}

function assertCleanTelemetry(tracker: TelemetryTracker) {
  expect(tracker.consoleErrors, 'Console errors').toEqual([]);
  expect(tracker.pageErrors, 'Uncaught page errors').toEqual([]);
  expect(tracker.serverErrors, 'HTTP 5xx responses').toEqual([]);
}

test.describe('Svelte 5 + Gruvbox Flat Glass OS App Shell', () => {
  test('GET / renders Live Dashboard hero, Gruvbox Flat Glass OS shell, and navbar links cleanly', async ({
    page,
  }) => {
    const tracker = attachTelemetryListeners(page);

    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page).toHaveTitle(/Spotify Analytics Dashboard/i);

    // Gruvbox Flat Glass OS shell elements
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('.terminal-grid-bg')).toBeVisible();
    await expect(page.locator('.ambient-glow-orb')).toHaveCount(3);
    await expect(page.locator('.liquid-glass-card').first()).toBeVisible();

    // Navbar brand and primary route links
    const header = page.locator('header');
    await expect(header).toBeVisible();
    await expect(header.locator('a[href="/"]').first()).toContainText('spotify://analytics');

    const nav = page.locator('nav[aria-label="Primary navigation"]');
    await expect(nav).toBeVisible();
    await expect(nav.locator('a[href="/"]')).toBeVisible();
    await expect(nav.locator('a[href="/vault"]')).toBeVisible();

    // Live Dashboard unauthenticated hero gate
    await expect(page.locator('h1')).toHaveText('spotify://analytics');
    await expect(page.getByText('/v1/me/top/*')).toBeVisible();
    await expect(page.getByText('/v1/me/player')).toBeVisible();
    await expect(page.getByText('/v1/me/tracks')).toBeVisible();
    await expect(page.getByText('/v1/search')).toBeVisible();
    await expect(page.getByRole('button', { name: /Connect with Spotify/i })).toBeEnabled();

    // Footer shell
    await expect(page.locator('footer')).toContainText('Liquid Acrylic Audio OS');

    assertCleanTelemetry(tracker);
  });

  test('GET /vault renders Offline Vault auth & telemetry gate cleanly', async ({ page }) => {
    const tracker = attachTelemetryListeners(page);

    await page.goto('/vault', { waitUntil: 'networkidle' });

    // Wait for session verification to complete and render the unauthenticated vault gate
    await expect(page.locator('h1')).toHaveText('spotify://vault');
    await expect(page.getByText('Lifetime Audio Vault', { exact: true })).toBeVisible();
    await expect(page.getByText('Auth Required', { exact: true })).toBeVisible();

    // Telemetry & feature badges
    await expect(page.getByText('Cloudflare D1 SQL')).toBeVisible();
    await expect(page.getByText('9 Staggered Charts')).toBeVisible();
    await expect(page.getByText('5 ML Models')).toBeVisible();

    await expect(
      page.getByRole('button', { name: /Connect Spotify to Access Vault/i })
    ).toBeEnabled();
    await expect(page.getByText('Strict multi-user data isolation per Spotify ID')).toBeVisible();

    assertCleanTelemetry(tracker);
  });

  test('Navbar navigation transitions cleanly between / and /vault', async ({ page }) => {
    const tracker = attachTelemetryListeners(page);

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toHaveText('spotify://analytics');

    await page.locator('nav[aria-label="Primary navigation"] a[href="/vault"]').click();
    await page.waitForURL('**/vault');
    await expect(page.locator('h1')).toHaveText('spotify://vault');

    await page.locator('nav[aria-label="Primary navigation"] a[href="/"]').click();
    await page.waitForURL(/\/$/);
    await expect(page.locator('h1')).toHaveText('spotify://analytics');

    assertCleanTelemetry(tracker);
  });
});
