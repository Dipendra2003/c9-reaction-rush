import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { offlinePlugin } from './build/offline.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), offlinePlugin()],
  build: { license: { fileName: 'licenses.md' } },
  server: {
    watch: { ignored: ['**/coverage/**', '**/playwright-report/**', '**/test-results/**'] },
  },
  test: {
    include: ['tests/{unit,integration}/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcovonly'],
      include: ['src/**/*.{ts,tsx}'],
    },
  },
})
