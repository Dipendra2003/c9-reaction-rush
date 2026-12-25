import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import { offlinePlugin } from './build/offline.ts'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const appVersion = `V${version.split('.')[0]}`
const buildId = process.env.VERCEL_DEPLOYMENT_ID
  ?? process.env.VERCEL_GIT_COMMIT_SHA
  ?? `local-${Date.now().toString(36)}`

export default defineConfig({
  plugins: [react(), tailwindcss(), offlinePlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  build: { license: { fileName: 'licenses.md' } },
  server: {
    watch: { ignored: ['**/coverage/**', '**/playwright-report/**', '**/test-results/**'] },
  },
  test: {
    include: ['tests/{unit,integration}/**/*.test.{ts,tsx}'],
    pool: 'threads',
    maxWorkers: 2,
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcovonly'],
      include: ['src/**/*.{ts,tsx}'],
    },
  },
})
