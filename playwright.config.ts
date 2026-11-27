import { defineConfig } from '@playwright/test';

const testUrl = 'http://127.0.0.1:4183';

export default defineConfig({
  testDir: './tests',
  testIgnore: '**/unit/**',
  use: { baseURL: testUrl, browserName: 'chromium', channel: process.env.PLAYWRIGHT_CHROME_CHANNEL, viewport: { width: 1440, height: 1000 } },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4183 --strictPort', url: testUrl },
});
