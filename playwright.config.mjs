import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60000,
  use: { baseURL: 'http://localhost:4321', launchOptions: { executablePath: process.env.CHROME_PATH } },
  webServer: { command: 'python3 -m http.server 4321', url: 'http://localhost:4321', stderr: 'ignore' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
});
