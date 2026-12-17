import { defineConfig, devices } from '@playwright/test';

const executable = process.env.QC_SYSTEM_CHROMIUM;
const origin = 'http://127.0.0.1:4314';
const chromium = {
  name: executable ? 'Chromium-system' : 'Chromium',
  use: {
    ...devices['Desktop Chrome'],
    ...(executable ? { launchOptions: { executablePath: executable } } : {}),
  },
};

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: process.env.CI ? 2 : 3,
  timeout: 25000,
  use: {
    baseURL: origin, viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
  },
  outputDir: './test-results/artifacts',
  reporter: [
    ['line'],
    ['json', { outputFile: './test-results/results.json' }],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
  ],
  projects: [
    chromium,
    ...(executable && !process.env.QC_EXTRA_ENGINES ? [] : [
      { name: 'Firefox', use: { ...devices['Desktop Firefox'] } },
      { name: 'WebKit', use: { ...devices['Desktop Safari'] } },
    ]),
  ],
  webServer: {
    command: 'node scripts/serve.mjs', url: origin,
    reuseExistingServer: false, timeout: 10000,
  },
});
