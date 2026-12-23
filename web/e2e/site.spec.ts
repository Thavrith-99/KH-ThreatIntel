import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { app, riskyTags } from '../tests/fixtures';

const pages = ['', 'reports/', 'reports/SAMPLE-0001/', 'stay-safe/', 'report-scam/', 'experts/', 'about/', 'privacy/'];

async function paste(page: Page, text: string) {
  await page.locator('#link').fill(text);
  await page.locator('#link-form [type=submit]').click();
}

for (const prefix of ['/', '/en/']) {
  for (const path of pages) {
    test(`accessible, no overflow, no errors: ${prefix}${path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      expect((await page.goto(prefix + path))?.status()).toBe(200);
      const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
      expect((await axe.analyze()).violations).toEqual([]);
      // Small foldable, small to large phones, sideways phones, tablets and a small laptop.
      for (const [width, height] of [[280, 653], [320, 568], [344, 882], [360, 640], [390, 844], [430, 932], [667, 375], [844, 390], [768, 1024], [820, 1180], [1024, 768]] as const) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} wide`).toBeLessThanOrEqual(width);
      }
      expect(errors).toEqual([]);
    });
  }
}

test('results are accessible, and checks send and store nothing', async ({ page, context }) => {
  await page.goto('/en/', { waitUntil: 'networkidle' });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const result = page.locator('#result');
  for (const [text, title] of [
    ['salary-schedule.example', 'Known threat'],
    ['https://ababank.com@login.example/', 'Warning signs'],
    ['https://news.example/', 'Not found - this does not mean it is safe'],
  ] as const) {
    await paste(page, text);
    await expect(result.getByRole('heading', { level: 2 })).toContainText(title);
    await expect(result).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.locator('#file').setInputFiles('../tests/sample-data/indicators/sample-file.txt');
  await expect(result).toContainText('Known threat');
  await expect(result).toContainText('SAMPLE DATA');
  expect(requests).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(page.url()).not.toContain('news');
  await result.getByRole('link').click();
  await expect(page).toHaveURL(/\/en\/reports\/SAMPLE-0001\/$/);
});

test('hostile text is shown as text', async ({ page }) => {
  let dialog = false;
  page.on('dialog', async (d) => { dialog = true; await d.dismiss(); });
  await page.goto('/en/');
  for (const text of [
    'https://x.example/<img src=x onerror=alert(1)>.exe',
    'https://"><script>alert(1)</script>@x.example/',
    'javascript:alert(1)',
  ]) await paste(page, text);
  for (const name of ['<img src=x onerror=alert(1)>.pdf.exe', '../../etc/passwd.exe', '\u202egpj.exe']) {
    await page.locator('#file').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from('harmless') });
    await expect(page.locator('#result')).toContainText('can run programs');
  }
  expect(await page.locator('#result img, #result script').count()).toBe(0);
  expect(dialog).toBe(false);
});

test('addresses are defanged but file names stay readable', async ({ page }) => {
  await page.goto('/en/');
  await paste(page, 'https://ababank.com@login.example/Salary.pdf.exe');
  await expect(page.locator('#result')).toContainText('login[.]example');
  await expect(page.locator('#result')).toContainText('Salary.pdf.exe');
});

test('tabs work with a keyboard, and a dropped file is checked', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('tab', { name: 'Link or message' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'File' })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'File' })).toBeVisible();
  await expect(page.locator('#link')).toBeHidden();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const opened = await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['harmless'], 'Salary.pdf.exe'));
    const send = (id: string) =>
      document.querySelector(id)!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return [send('h1'), send('#drop')];
  });
  expect(opened).toEqual([false, false]);
  await expect(page.locator('#result')).toContainText('Salary.pdf.exe');
});

test('an Android app is checked on the device', async ({ page }) => {
  await page.goto('/en/', { waitUntil: 'networkidle' });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.locator('#file').setInputFiles({ name: 'bank.apk', mimeType: 'application/octet-stream', buffer: app(riskyTags) });
  const result = page.locator('#result');
  await expect(result.getByRole('heading', { level: 2 })).toHaveText('High risk');
  await expect(result).toContainText('Do not install it');
  await result.getByText('Technical details').click();
  await expect(result).toContainText('com.example.fakebank');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(requests).toEqual([]);
});

test('a whole message is checked, and the result can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Message', exact: true }).click();
  const result = page.locator('#result');
  await expect(result).toContainText('2 links found');
  await expect(result.locator('article').nth(0)).toContainText('Known threat');
  await expect(result.locator('article').nth(1)).toContainText('Warning signs');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await result.getByRole('button', { name: 'Copy result' }).first().click();
  await expect(result.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Known threat');
  expect(copied).toContain('SAMPLE DATA');
  expect(copied).not.toContain('salary-schedule.example');
  await result.getByRole('button', { name: 'New check' }).first().click();
  await expect(result).toBeEmpty();
  await page.getByRole('button', { name: 'Paste' }).click();
  await expect(page.locator('#link')).toHaveValue(/Known threat/);
});

test('the verdict is not hidden behind the header', async ({ page }) => {
  await page.goto('/');
  for (const example of await page.locator('[data-example]').all()) {
    await example.click();
    const top = (await page.locator('#result > :first-child').boundingBox())!.y;
    const header = (await page.locator('header .bar').boundingBox())!;
    expect(top).toBeGreaterThanOrEqual(header.y + header.height);
    expect(top).toBeLessThan(400);
  }
});

test('QR codes are read on the device', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('tab', { name: 'QR code' }).click();
  const result = page.locator('#result');
  const field = (tag: string, value: string) => tag + String(value.length).padStart(2, '0') + value;
  const payment = `${field('00', '01')}${field('01', '11')}${field('58', 'KH')}${field('59', 'SAMPLE SHOP')}${field('60', 'Phnom Penh')}`;
  for (const [text, expected] of [
    ['https://ababank-kh.example/pay', 'looks like a well-known website'],
    [payment, 'SAMPLE SHOP'],
    ['just some words', 'holds text, not a link'],
  ] as const) {
    const buffer = await QRCode.toBuffer(text, { width: 500 });
    await page.locator('#qr').setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer });
    await expect(result).toContainText(expected);
  }
  await page.locator('#qr').setInputFiles({ name: 'no.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(result).toContainText('not a picture');
  await page.locator('#qr').setInputFiles({ name: 'page.png', mimeType: 'image/png', buffer: await page.locator('h1').screenshot() });
  await expect(result).toContainText('no QR code');
});

test('a file over 100 MB is not read into memory', async ({ page }) => {
  await page.goto('/en/');
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#file')!;
    const part = new Uint8Array(1024 * 1024);
    const file = new File(Array(101).fill(part), 'big.txt');
    file.arrayBuffer = () => { throw new Error('read the whole file'); };
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  });
  await expect(page.locator('#result')).toContainText('over 100 MB');
});

test('Khmer is first and the language switch keeps the page', async ({ page }) => {
  await page.goto('/stay-safe/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  await expect(page.getByText('មិនទាន់បានពិនិត្យ')).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL('/en/stay-safe/');
});

test('strict policy: no inline code and headers match the page', async ({ page }) => {
  await page.goto('/en/');
  expect(await page.locator('script:not([src]), style, [style], [onclick]').count()).toBe(0);
  const policy = await page.locator('meta[http-equiv]').getAttribute('content');
  expect(policy).not.toContain('unsafe');
  expect(readFileSync('public/_headers', 'utf8')).toContain(`${policy}; frame-ancestors 'none'`);
});

test('dangerous addresses are never clickable', async ({ page }) => {
  for (const path of ['/en/experts/', '/en/reports/SAMPLE-0001/']) {
    await page.goto(path);
    expect(await page.locator('a[href*="salary-schedule"]').count()).toBe(0);
    expect(await page.locator('main').innerText()).not.toContain('salary-schedule.example');
  }
});

test('a changed text removes the old result', async ({ page }) => {
  await page.goto('/en/');
  await paste(page, 'aba-bank.example');
  await expect(page.locator('#result')).toContainText('Warning signs');
  await page.locator('#link').fill('https://www.ababank.com/');
  await expect(page.locator('#result')).toBeEmpty();
  await page.locator('#link-form [type=submit]').click();
  await expect(page.locator('#result')).toContainText("Matches ABA Bank's official address");
  await expect(page.locator('#result')).toContainText('Never share');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a scam message with no link gets advice', async ({ page }) => {
  await page.goto('/en/');
  await paste(page, 'Mom, I lost my phone. Send me 200 dollars…');
  await expect(page.locator('#result')).toContainText('asks for money');
  await expect(page.locator('#result')).toContainText('Do not send money');
});

test('text with nothing to check gives an error at the box', async ({ page }) => {
  await page.goto('/en/');
  const box = page.locator('#link');
  await paste(page, 'hello');
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(box).toHaveAccessibleDescription(/no link/);
  await expect(box).toBeFocused();
  await expect(page.locator('#result')).toBeEmpty();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await box.fill('news.example');
  await expect(box).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#link-error')).toBeHidden();
});

test('advice comes first, and only the most serious result is open', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Message', exact: true }).click();
  const cards = page.locator('#result article');
  await expect(cards.nth(0).locator('h3').first()).toHaveText('What to do next');
  await expect(cards.nth(0).getByText('Do not open it')).toBeVisible();
  await expect(cards.nth(1).getByText('Do not open it')).toBeHidden();
  await cards.nth(1).locator('summary').click();
  await expect(cards.nth(1).getByText('Do not open it')).toBeVisible();
});

test('one result fits on a phone screen', async ({ page }) => {
  await page.goto('/en/');
  for (const text of ['aba-bank.example', 'https://www.ababank.com/', 'news.example']) {
    await paste(page, text);
    expect((await page.locator('#result article').boundingBox())!.height).toBeLessThan(500);
  }
});

test('a result uses the full width on a computer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const path of ['/', '/en/']) {
    await page.goto(path);
    await page.locator('[data-example]').first().click();
    const card = page.locator('#result article').first();
    const box = (await card.boundingBox())!;
    expect(box.width).toBeGreaterThan(1100);
    expect(box.height).toBeLessThan(500);
    await expect(card.getByRole('heading', { level: 2 })).toBeInViewport();
    // What to do and why stand side by side.
    const [next, why] = await Promise.all([0, 1].map((i) => card.locator('section').nth(i).boundingBox()));
    expect(next!.y).toBe(why!.y);
  }
});

test('the example in the picture can be checked', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Check this example' }).click();
  await expect(page.locator('#result')).toContainText('Warning signs');
  await expect(page.locator('#result')).toContainText('Salary Schedule[.]pdf[.]exe');
});

test('sharing text is present, and other sites cannot frame the page', async ({ page }) => {
  const response = (await page.goto('/en/stay-safe/'))!;
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  for (const name of ['og:title', 'og:description', 'og:site_name']) {
    await expect(page.locator(`meta[property="${name}"]`)).toHaveAttribute('content', /.{5}/);
  }
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.{20}/);
});

test('the Check button is visible on first load on phones', async ({ page }) => {
  for (const path of ['/', '/en/']) {
    await page.goto(path);
    for (const [width, height] of [[360, 720], [360, 640], [375, 667], [390, 664], [412, 732], [430, 740]] as const) {
      await page.setViewportSize({ width, height });
      const button = (await page.locator('#link-form [type=submit]').boundingBox())!;
      const menu = (await page.locator('nav').boundingBox())!;
      expect(button.y + button.height, `${path} ${width}x${height}`).toBeLessThanOrEqual(menu.y);
    }
  }
});

test('a sideways phone keeps most of the screen for content', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('/');
  await page.locator('[data-example]').first().click();
  const menu = (await page.locator('nav').boundingBox())!;
  const bar = (await page.locator('header').boundingBox())!;
  expect(menu.y - Math.max(0, bar.y + bar.height)).toBeGreaterThan(250);
  expect((await page.locator('#result .verdict').boundingBox())!.y).toBeGreaterThanOrEqual(0);
});

test('Khmer words are not split on narrow phones', async ({ page }) => {
  await page.goto('/');
  for (const width of [280, 320, 344, 360]) {
    await page.setViewportSize({ width, height: 640 });
    // The browser's own Khmer dictionary splits some words wrongly, so the words are listed here.
    const split = await page.evaluate(() => {
      const bad: string[] = [];
      for (const node of document.querySelectorAll('label, .tabs button, .button, .small, nav .short')) {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const text = walker.currentNode;
          for (const word of ['សារ', 'តំណ', 'បិទភ្ជាប់', 'ឯកសារ', 'កម្មវិធី', 'ពិនិត្យ', 'ជ្រើសរើស', 'រូបភាព', 'ជំនួយ', 'ស្រាវជ្រាវ']) {
            const at = text.textContent!.indexOf(word);
            if (at < 0) continue;
            const range = document.createRange();
            range.setStart(text, at);
            range.setEnd(text, at + word.length);
            const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
            if (lines.size > 1) bad.push(word);
          }
        }
      }
      return bad;
    });
    expect(split, `${width} wide`).toEqual([]);
  }
});

test('empty input and empty files are explained', async ({ page }) => {
  await page.goto('/en/');
  await paste(page, '  ');
  await expect(page.locator('#link')).toHaveAccessibleDescription(/Paste a link or message first/);
  await page.locator('#file').setInputFiles({ name: 'list.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) });
  await expect(page.locator('#result')).toContainText('file is empty');
  await expect(page.locator('#result')).not.toContainText('Not found');
  await page.locator('#file').setInputFiles({ name: 'Salary.pdf.exe', mimeType: 'text/plain', buffer: Buffer.alloc(0) });
  await expect(page.locator('#result')).toContainText('Warning signs');
  await expect(page.locator('#result')).toContainText('file is empty');
});

test('a missing page is explained in both languages', async ({ page }) => {
  expect((await page.goto('/en/no-such-page/'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('រកមិនឃើញទំព័រនេះទេ');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('one weak sign gives a softer answer', async ({ page }) => {
  await page.goto('/en/');
  await paste(page, 'Meeting is urgent, please send the report today');
  await expect(page.locator('#result').getByRole('heading', { level: 2 })).toHaveText('Be careful');
  await expect(page.locator('#result')).toContainText('can be a normal message');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('the footer and pages show the licence terms', async ({ page, request }) => {
  const site = JSON.parse(readFileSync('src/data/site.json', 'utf8'));
  await page.goto('/en/');
  const footer = page.locator('footer');
  await expect(footer).toContainText(`© ${new Date().getFullYear()} KH-ThreatIntel. All rights reserved.`);
  await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveCount(site.sourceUrl ? 1 : 0);
  await page.goto('/en/experts/');
  await expect(page.locator('#terms')).toContainText('Do not sell them');
  const notices = await (await request.get('/third-party.txt')).text();
  expect(notices).toContain('SIL Open Font License');
  expect(notices).toContain('Apache License');
});
