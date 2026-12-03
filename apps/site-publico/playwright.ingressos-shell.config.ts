import { defineConfig, devices } from '@playwright/test';

/**
 * E2E ingressos shell — produção: `npm run start` + JWT_SECRET (webServer abaixo).
 * Dev local: `INGRESSOS_E2E_REUSE_SERVER=1` + `FRONTEND_URL=http://127.0.0.1:3010`
 *   (next dev já rodando; evita conflito EADDRINUSE em :3000).
 */
const baseURL = process.env.FRONTEND_URL || 'http://127.0.0.1:3000'
const reuseExternalServer = process.env.INGRESSOS_E2E_REUSE_SERVER === '1'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  ...(reuseExternalServer
    ? {}
    : {
        webServer: {
          command:
            process.platform === 'win32'
              ? 'cmd /c "set JWT_SECRET=test-secret-key-for-e2e-local-only!!&& npm run start"'
              : 'JWT_SECRET=test-secret-key-for-e2e-local-only!! npm run start',
          url: `${baseURL.replace(/\/$/, '')}/ingressos`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});