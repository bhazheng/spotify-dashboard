import { test, expect } from '@playwright/test';

test('dashboard has title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Spotify/);
});