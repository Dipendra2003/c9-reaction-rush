import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerOffline } from '../../src/offline/register'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('offline startup', () => {
  it('degrades gracefully without service worker support', async () => {
    await expect(registerOffline()).resolves.toBe(false)
  })

  it('does not report readiness when the browser discards an installing worker', async () => {
    // Registration can resolve before the browser has finished installing the cache.
    const worker = Object.assign(new EventTarget(), { state: 'installing' })
    const removal = vi.spyOn(worker, 'removeEventListener')
    vi.stubGlobal('navigator', {
      serviceWorker: { register: () => Promise.resolve({ installing: worker }) },
    })

    const readiness = registerOffline()
    await Promise.resolve()
    worker.state = 'redundant'
    worker.dispatchEvent(new Event('statechange'))

    await expect(readiness).resolves.toBe(false)
    expect(removal).toHaveBeenCalledWith('statechange', expect.any(Function))
  })
})
