import { defineConfig, devices } from '@playwright/test'

// I test girano sulla build vera: CSP e service worker esistono solo lì.
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, workers: 3, timeout: 45_000, expect: { timeout: 8_000 }, reporter: 'list',
  use: { actionTimeout: 8_000, baseURL: 'http://localhost:4173', locale: 'it-IT', timezoneId: 'Europe/Rome' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefono', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
})
