import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'

// Generate the worker last so every lazy chunk and public asset is available on first install.
export function offlinePlugin(): Plugin {
  let root: string
  let publicDir: string
  const filename = 'sw.js'
  return {
    name: 'reaction-rush-offline',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root
      publicDir = config.publicDir
    },
    buildStart() {
      this.emitFile({
        type: 'chunk',
        id: join(root, 'src/offline/worker/index.ts'),
        fileName: filename,
      })
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const worker = bundle[filename]
        if (worker?.type !== 'chunk') throw new Error('Missing service worker bundle')
        const assets = new Map<string, string | Uint8Array>()
        for (const file of await readdir(publicDir, { recursive: true })) {
          if (/\.(webmanifest|png|svg|webp|avif|jpe?g|ico|woff2?)$/i.test(file)) {
            assets.set(file.replaceAll('\\', '/'), await readFile(join(publicDir, file)))
          }
        }
        for (const file of Object.values(bundle)) {
          if (file !== worker && file.fileName !== 'licenses.md' && !file.fileName.endsWith('.map')) {
            assets.set(file.fileName, file.type === 'asset' ? file.source : file.code)
          }
        }
        const entries = [...assets].sort(([a], [b]) => a.localeCompare(b))
        const paths = entries.map(([path]) => path)
        const digest = createHash('sha256').update(worker.code).update(JSON.stringify(paths))
        for (const [, source] of entries) digest.update(source)
        const version = digest.digest('hex').slice(0, 16)
        worker.code = `self.precache = ${JSON.stringify({ version, paths })}\n${worker.code}`
      },
    },
  }
}

