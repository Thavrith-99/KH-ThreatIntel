import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: true,
  fullyParallel: true,
  workers: 4,
  projects: [
    // Most tests need a filled threat list, so they use a separate build with made-up data.
    { name: 'phone', testMatch: 'site.spec.ts', use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4331' } },
    // The real build in `dist`, as the public will see it.
    { name: 'public', testMatch: 'public.spec.ts', use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4332' } },
    // The same site in a folder, as on GitHub Pages.
    { name: 'pages', testMatch: 'pages.spec.ts', use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:4333' } },
  ],
  webServer: [
    { command: 'npx astro build && node e2e/serve.mjs node_modules/.samples-build 4331', url: 'http://127.0.0.1:4331', env: { KHTI_SAMPLES: '1' }, reuseExistingServer: false },
    { command: 'node e2e/serve.mjs dist 4332', url: 'http://127.0.0.1:4332', reuseExistingServer: false },
    { command: 'npx astro build && node e2e/serve.mjs node_modules/.pages-build 4333 /KH-ThreatIntel', url: 'http://127.0.0.1:4333/KH-ThreatIntel/', env: { KHTI_BASE: '/KH-ThreatIntel' }, reuseExistingServer: false },
  ],
});
