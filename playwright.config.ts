import { defineConfig, devices } from '@playwright/test'

// The real server and the built page, with a stand-in for the model.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4400', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chromium' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chromium' } },
  ],
  webServer: [
    { command: 'node e2e/model.js', port: 4401, env: { MODEL_PORT: '4401' } },
    { command: 'node server.js', port: 4400, env: { PORT: '4400', INFER_URL: 'http://127.0.0.1:4401', VISITOR_LIMIT: '1000', REPLIES_AT_ONCE: '50' } },
    // A public demo.
    { command: 'node server.js', port: 4402, env: { PORT: '4402', INFER_URL: 'http://127.0.0.1:4401', FREE_MESSAGES: '2', REPLIES_AT_ONCE: '50' } },
  ],
})
