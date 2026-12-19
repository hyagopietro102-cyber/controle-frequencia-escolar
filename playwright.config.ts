import { defineConfig, devices } from '@playwright/test'

const port = 3147
export default defineConfig({
  testDir: './tests/e2e',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:' + port,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port ' + port,
    url: 'http://127.0.0.1:' + port,
    reuseExistingServer: false,
  },
})
