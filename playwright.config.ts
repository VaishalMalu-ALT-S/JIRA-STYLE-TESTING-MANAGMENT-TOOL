import { defineConfig } from '@playwright/test'

// UI smoke tests: the Supabase API is stubbed in the spec, so no backend is needed.
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:5199', channel: 'msedge' },
  webServer: {
    command: 'npx vite --port 5199 --strictPort --bypass-lock', url: 'http://localhost:5199', reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: 'http://supabase.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'stub-key' },
  },
})
