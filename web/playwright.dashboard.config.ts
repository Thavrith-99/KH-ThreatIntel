import { defineConfig } from '@playwright/test';

/** Tests the dashboard with a real server and a new, temporary database. Ports 8000 and 8001 must be free. */
export default defineConfig({
  testDir: 'e2e-dashboard',
  outputDir: 'test-results/dashboard',
  globalSetup: './e2e-dashboard/start.ts',
  globalTeardown: './e2e-dashboard/stop.ts',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:8001', actionTimeout: 8000, viewport: { width: 1280, height: 850 } },
});
