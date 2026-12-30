import { defineConfig } from '@playwright/test';

const base = process.env.E2E_BASE ?? 'http://127.0.0.1:3000';
const local = base.includes('127.0.0.1');

/** Local runs start both servers. Set E2E_BASE to test a deployed site instead. */
export default defineConfig({
  testDir: './e2e',
  timeout: 540_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: base, viewport: { width: 1100, height: 700 }, trace: process.env.CI ? 'on-first-retry' : 'off', screenshot: 'only-on-failure', channel: 'chromium',
    launchOptions: { args: process.env.CI ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: local
    ? [
        { command: 'pnpm --filter realtime dev', url: 'http://127.0.0.1:8787/health', reuseExistingServer: true, timeout: 90_000 },
        { command: process.env.CI ? 'pnpm --filter web start' : 'pnpm --filter web dev', url: 'http://127.0.0.1:3000', reuseExistingServer: true, timeout: 120_000 },
      ]
    : undefined,
});
