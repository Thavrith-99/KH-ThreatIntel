import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the public pages show no sample or draft data', async ({ page }) => {
  for (const prefix of ['/', '/en/']) {
    for (const path of ['', 'reports/', 'reports/KHTI-2026-001/', 'stay-safe/', 'report-scam/', 'experts/', 'about/', 'privacy/']) {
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

test('the landing page moves once, for less than 5 seconds, and then shows everything', async ({ page }) => {
  for (const path of ['/', '/en/']) {
    await page.goto(path);
    for (const part of ['.scene', '.name']) {
      await page.locator(part).evaluate((node) => node.scrollIntoView({ block: 'center' }));
      await expect(page.locator(`${part}.seen`)).toBeVisible();
      const ends = await page.locator(part).evaluate((node) => node.getAnimations({ subtree: true }).map((a) => Number(a.effect?.getComputedTiming().endTime)));
      expect(ends.length).toBeGreaterThan(3);
      expect(Math.max(...ends)).toBeLessThan(5000);
      await expect.poll(() => page.locator(part).evaluate((node) => node.getAnimations({ subtree: true }).every((a) => a.playState === 'finished'))).toBe(true);
    }
    expect(await page.locator('.scene .bubble, .scene .sign, .name dt, .name dd').evaluateAll((nodes) => nodes.filter((n) => /100%/.test(getComputedStyle(n).clipPath)).length)).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

test('nothing moves or hides for a person who asks for less motion, or without JavaScript', async ({ browser, baseURL }) => {
  for (const options of [{ reducedMotion: 'reduce' as const }, { javaScriptEnabled: false }]) {
    const page = await (await browser.newContext({ baseURL: baseURL ?? '', ...options })).newPage();
    await page.goto('/en/');
    for (const part of await page.locator('.scene .bubble, .scene .sign, .scene mark, .name dt, .name dd').all()) {
      await expect(part).toHaveCSS('animation-name', 'none');
      await expect(part).toHaveCSS('clip-path', 'none');
    }
    await page.context().close();
  }
});
