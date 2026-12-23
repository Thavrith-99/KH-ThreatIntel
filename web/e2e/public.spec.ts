import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the public pages show no sample or draft data', async ({ page }) => {
  for (const prefix of ['/', '/en/']) {
    for (const path of ['', 'reports/', 'stay-safe/', 'report-scam/', 'experts/', 'about/', 'privacy/']) {
      expect((await page.goto(prefix + path))?.status()).toBe(200);
      expect(await page.locator('body').innerText(), prefix + path).not.toMatch(/sample|draft|TODO|គំរូ|សេចក្តីព្រាង/i);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  }
  expect((await page.goto('/en/reports/SAMPLE-0001/'))?.status()).toBe(404);
});

test('no built file holds a sample entry', () => {
  for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(html|js|json|csv|yar|yml)$/.test(entry.name)) continue;
    expect(readFileSync(join(entry.parentPath, entry.name), 'utf8'), entry.name).not.toContain('SAMPLE-0001');
  }
});

test('the check still works with the published list', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Fake bank link' }).click();
  await expect(page.locator('#result').getByRole('heading', { level: 2 })).toHaveText('Warning signs');
});
