import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  timeout: 45_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off'
  },
  webServer: {
    command: 'ALLOW_ADMIN_TEST_MODE=true npx vite build --config apps/web/vite.config.ts --outDir .preview/dist && npx vite preview --outDir .preview/dist --config apps/web/vite.config.ts --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 60_000
  },
  projects: [
    {
      name: 'iphone-15',
      use: {
        browserName: 'chromium',
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true
      }
    },
    {
      name: 'iphone-16-landscape',
      use: {
        browserName: 'chromium',
        viewport: { width: 852, height: 393 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true
      }
    },
    {
      name: 'macbook-pro',
      use: {
        browserName: 'chromium',
        viewport: { width: 1440, height: 900 },
        hasTouch: false
      }
    }
  ]
});
