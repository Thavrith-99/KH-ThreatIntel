import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sql } from './server';

test.describe.configure({ mode: 'serial' });
const HOSTILE = 'Open this <img src=x onerror=alert(1)> now';

/** A passkey made in software, so nobody has to touch a real one. */
async function addDevice(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
}
async function setUp(page: Page, code = sql('SELECT khti.owner_code()')) {
  await addDevice(page);
  await page.goto('/');
  await page.getByLabel('Setup code').fill(code);
  await page.getByRole('button', { name: 'Set up this device' }).click();
  await expect(page.locator('.brief h1')).toBeVisible();
}
async function looksRight(page: Page) {
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `fits ${width}`).toBe(true);
    if (width === 1280 || width === 390) expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 850 });
}

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (m) => m.type() === 'error' && !/40[13]/.test(m.text()) && problems.push(m.text()));
  page.on('request', (r) => !/^http:\/\/(localhost|127\.0\.0\.1):8001\//.test(r.url()) && problems.push(`outside: ${r.url()}`));
});
test.afterEach(() => expect(problems).toEqual([]));

test('login: explains itself, refuses a wrong code, and works again after logout', async ({ page }) => {
  await page.goto('http://127.0.0.1:8001/');
  await expect(page).toHaveURL('http://localhost:8001/');
  await expect(page.locator('#nav')).toBeHidden();
  await looksRight(page);
  await page.evaluate(() => {
    const real = navigator.credentials.get.bind(navigator.credentials);
    navigator.credentials.get = () => {
      navigator.credentials.get = real;
      return Promise.reject(new DOMException('closed', 'NotAllowedError'));
    };
  });
  await page.locator('#to-login').click();
  await page.locator('#login').click();
  await expect(page.locator('#message')).toContainText('never set up');
  await page.locator('#to-setup').click();
  await page.getByLabel('Setup code').fill('wrong-code-wrong-code');
  await page.getByRole('button', { name: 'Set up this device' }).click();
  await expect(page.locator('#message')).toContainText('wrong, used or too old');

  await setUp(page);
  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict' });
  await page.locator('#logout').click();
  await expect(page.locator('#setup-box')).toBeHidden();
  await page.locator('#login').click();
  await expect(page.locator('.brief h1')).toBeVisible();
});

test('overview: numbers agree with the database', async ({ page, request }) => {
  const sent = await request.post('http://localhost:8000/v1/scam-reports', { data: { value: HOSTILE, category: 'other', source_app: 'email', agree: true } });
  expect(sent.status()).toBe(202);
  await setUp(page);
  await expect(page.locator('.brief h1')).toHaveText('7 items wait for you. Start with these 4.');
  const total = sql('SELECT count(*) FROM khti.report WHERE day > khti.today() - 14');
  await expect(page.locator('.head.sub h2')).toHaveText(`${total} reports received`);
  await looksRight(page);
});

test('review: hostile text, checker, and a decision after the session ends', async ({ page }) => {
  await setUp(page);
  await page.locator('nav a[href="#review"]').click();
  await expect(page.locator('#detail')).toContainText('ababank[.]com');
  await expect(page.locator('.review .tag', { hasText: 'Warning signs' })).toHaveCount(5);
  await looksRight(page);
  await page.getByLabel('Search').fill('onerror');
  await page.getByLabel('Search').press('Enter');
  await expect(page.locator('.review .list .row')).toHaveCount(1);
  await expect(page.locator('#detail .value')).toHaveText(HOSTILE);
  await expect(page.locator('main img, main script, main a')).toHaveCount(0);

  const approve = page.getByRole('button', { name: 'Approve', exact: true });
  await approve.click();
  await expect(page.locator('#detail .error')).toContainText('Write why');
  await page.locator('#detail textarea').fill('Test <b>reason</b>');
  await approve.click();
  await expect(page.locator('#detail .error')).toContainText('how sure');
  await page.locator('#detail select').selectOption('medium');
  sql('DELETE FROM khti.session');
  await approve.click();
  await expect(page.locator('#login-box')).toBeVisible();
  await expect(page.locator('#main > *')).toHaveCount(0);
  await page.locator('#login').click();
  await expect(page.locator('#detail textarea')).toHaveValue('Test <b>reason</b>');
  await approve.click();
  await expect(page.getByText('No items match')).toBeVisible();
  expect(sql("SELECT status FROM khti.item WHERE value LIKE '%onerror%'")).toBe('approved');

  await page.locator('nav a[href="#activity"]').click();
  await expect(page.locator('tbody')).toContainText('Test <b>reason</b>');
  await expect(page.locator('tbody')).toContainText('medium confidence');
  await looksRight(page);
});

test('people: a turned off person is out at once', async ({ page, browser }) => {
  await setUp(page);
  await page.locator('nav a[href="#people"]').click();
  await page.getByLabel('Name', { exact: true }).fill('<img src=x>');
  await page.getByRole('button', { name: 'Add this person' }).click();
  const code = await page.locator('#newcode code').textContent();
  await looksRight(page);
  const other = await (await browser.newContext({ baseURL: 'http://localhost:8001' })).newPage();
  await setUp(other, code ?? '');
  await expect(other.locator('#nav-people')).toBeHidden();
  await page.getByRole('button', { name: 'Turn off <img' }).click();
  await expect(page.getByRole('button', { name: 'Turn on <img' })).toBeVisible();
  await other.locator('nav a[href="#review"]').click();
  await expect(other.locator('#login-box')).toBeVisible();
  await expect(other.locator('#main > *')).toHaveCount(0);
});

test('long lists load in parts', async ({ page }) => {
  sql(`INSERT INTO khti.item (kind, value, value_hash, language)
         SELECT 'message', 'bulk ' || n, sha256(n::text::bytea), 'en' FROM generate_series(1, 120) n;
       INSERT INTO khti.report (item_id, category, source_app) SELECT id, 'other', 'sms' FROM khti.item WHERE value LIKE 'bulk %'`);
  await setUp(page);
  await page.locator('nav a[href="#review"]').click();
  await page.getByLabel('Search').fill('bulk');
  await page.getByLabel('Search').press('Enter');
  await page.getByRole('button', { name: 'Show more (70 left)' }).click();
  await page.getByRole('button', { name: 'Show more (20 left)' }).click();
  await expect(page.locator('.review .list .row')).toHaveCount(120);
});
