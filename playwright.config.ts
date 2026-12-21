import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser', fullyParallel: false, workers: 1,
  // Full-page captures and Axe scans traverse dense administrative screens.
  // Keep assertions strict while giving the complete user journey enough time.
  timeout: 120000, retries: 0,
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure', ...(process.env.VISUAL_REVIEW === 'yes' ? { channel: 'chrome' } : {}) },
  reporter: [['list']],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173', reuseExistingServer: false,
    env: { VITE_API_PROXY_TARGET: 'http://127.0.0.1:31049' },
  },
});
