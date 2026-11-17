// @ts-check
const { defineConfig } = require('@playwright/test');

const port = process.env.SCM_E2E_PORT || '8088';
const channel = process.env.SCM_E2E_CHANNEL || 'msedge';

module.exports = defineConfig({
  testDir: './specs',
  // One shop, shared module settings (tag mode is switched per spec file) — run serially.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    // System Edge — no Playwright browser download needed. Override with SCM_E2E_CHANNEL;
    // SCM_E2E_CHANNEL=bundled uses the Chromium that `npx playwright install chromium` fetched (CI).
    channel: channel === 'bundled' ? undefined : channel,
    headless: true,
    locale: 'en-US',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
});
