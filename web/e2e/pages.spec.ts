import { expect, test } from '@playwright/test';

const base = '/KH-ThreatIntel';

test('every link and file works when the site is in a folder', async ({ page, request }) => {
  const problems: string[] = [];
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  const seen = new Set([`${base}/`]);
  for (const path of seen) {
    const type = (await request.get(path)).headers()['content-type'] ?? '';
    if (!type.includes('text/html')) {
      expect((await request.get(path)).status(), path).toBe(200);
      continue;
    }
    expect((await page.goto(path))?.status(), path).toBe(200);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
    for (const link of await page.locator('a[href]').evaluateAll((nodes) => nodes.map((n) => (n as HTMLAnchorElement).href))) {
      const url = new URL(link);
      if (url.origin !== new URL(page.url()).origin) continue;
      expect(url.pathname, `link on ${path}`).toMatch(/^\/KH-ThreatIntel\//);
      seen.add(url.pathname);
    }
  }
  expect(seen.size).toBeGreaterThan(15);
  expect(problems).toEqual([]);
});

test('the check works in a folder, and its report link is right', async ({ page }) => {
  await page.goto(`${base}/en/`);
  await page.getByLabel('Paste a link or message').fill('a9f377fe2b900296eee709da594ac79652ad3429b4bde47a2a49a4f42497035b');
  await page.getByRole('button', { name: 'Check now' }).click();
  await expect(page.locator('#result h2')).toBeVisible();
  for (const link of await page.locator('#result a[href^="/"]').all()) await expect(link).toHaveAttribute('href', /^\/KH-ThreatIntel\//);
  expect((await page.goto(`${base}/not-here/`))?.status()).toBe(404);
  await page.getByRole('link', { name: 'Go to the Check page' }).click();
  await expect(page).toHaveURL(new RegExp(`${base}/en/$`));
});
