import { defineConfig, devices } from '@playwright/test';

// The browser harness. It only ever talks to a server started on this machine
// against a throwaway Postgres, never to a deployed host.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: 'http://localhost:3100',
    locale: 'en-GB',
    colorScheme: 'light',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run start:test',
    url: 'http://localhost:3100/api/health',
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
