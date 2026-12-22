import type { FullConfig } from '@playwright/test'
import { preview } from 'vite'

// Keep Vite in this process so teardown also closes the listener on Windows.
export default async function startPreview(config: FullConfig) {
  const address = config.projects[0]?.use.baseURL
  if (!address) throw new Error('Playwright needs a preview baseURL')
  const { hostname, port } = new URL(address)
  const server = await preview({
    preview: { host: hostname, port: Number(port), strictPort: true },
  })
  return () => server.close()
}
