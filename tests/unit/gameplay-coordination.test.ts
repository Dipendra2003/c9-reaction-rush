import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquireGameplayLock, releaseGameplayLock, withExclusiveGameplayLock } from '../../src/offline/gameplay-coordination'

function makeLockManager() {
  let shared = 0
  let exclusive = false
  const manager = {
    request: async (
      name: string,
      options: { mode: 'shared' | 'exclusive'; ifAvailable?: boolean },
      callback: (lock: Lock | null) => Promise<unknown>,
    ) => {
      const available = options.mode === 'shared' ? !exclusive : !exclusive && shared === 0
      if (!available) return callback(null)
      if (options.mode === 'shared') shared += 1
      else exclusive = true
      try {
        return await callback({ name, mode: options.mode })
      } finally {
        if (options.mode === 'shared') shared -= 1
        else exclusive = false
      }
    },
  }
  return manager as unknown as LockManager
}

afterEach(() => {
  releaseGameplayLock()
  vi.unstubAllGlobals()
})

describe('cross-tab gameplay coordination', () => {
  it('prevents an update lock while a gameplay lease is held, then allows it after release', async () => {
    vi.stubGlobal('navigator', { locks: makeLockManager() })
    expect(await acquireGameplayLock()).toBe(true)
    const operation = vi.fn(() => Promise.resolve(true))

    expect(await withExclusiveGameplayLock(operation)).toEqual({ acquired: false, reason: 'busy' })
    expect(operation).not.toHaveBeenCalled()

    releaseGameplayLock()
    await Promise.resolve()
    await Promise.resolve()
    expect(await withExclusiveGameplayLock(operation)).toEqual({ acquired: true, value: true })
    expect(operation).toHaveBeenCalledOnce()
  })

  it('fails closed when the browser cannot coordinate locks', async () => {
    vi.stubGlobal('navigator', {})
    const operation = vi.fn(() => Promise.resolve(true))

    expect(await acquireGameplayLock()).toBe(true)
    expect(await withExclusiveGameplayLock(operation)).toEqual({ acquired: false, reason: 'unavailable' })
    expect(operation).not.toHaveBeenCalled()
  })
})