import { defineConfig } from '@playwright/test'

// The app must already be running, for example with docker compose.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 }, // GitHub's machines are busy and draw the 3D opening without a graphics card
  reporter: [['list']],
  use: {
    baseURL: process.env.APP_URL ?? 'http://localhost:3000',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
})
