const gameplayLockName = 'c9-reaction-rush:gameplay'

let releaseGameplayHold: (() => void) | null = null
let gameplayLockRequest: Promise<boolean> | null = null

/** Hold a shared origin-wide lock for the complete duration of a gameplay session. */
export function acquireGameplayLock(): Promise<boolean> {
  if (releaseGameplayHold) return Promise.resolve(true)
  if (gameplayLockRequest) return gameplayLockRequest
  if (!navigator.locks) return Promise.resolve(true)

  let releaseHold!: () => void
  const hold = new Promise<void>((resolve) => { releaseHold = resolve })
  let resolveAcquired!: (acquired: boolean) => void
  const acquired = new Promise<boolean>((resolve) => { resolveAcquired = resolve })
  let request: Promise<unknown>
  try {
    request = navigator.locks.request(
      gameplayLockName,
      { mode: 'shared', ifAvailable: true },
      async (lock) => {
        if (!lock) {
          resolveAcquired(false)
          return
        }
        releaseGameplayHold = releaseHold
        resolveAcquired(true)
        await hold
      },
    )
  } catch {
    resolveAcquired(false)
    request = Promise.resolve()
  }

  void request.catch(() => {
    if (releaseGameplayHold === releaseHold) releaseGameplayHold = null
    releaseHold()
    resolveAcquired(false)
  })

  gameplayLockRequest = acquired
  void acquired.then(() => {
    if (gameplayLockRequest === acquired) gameplayLockRequest = null
  })
  return acquired
}

export function releaseGameplayLock() {
  const release = releaseGameplayHold
  releaseGameplayHold = null
  release?.()
}

/** Run an update operation only while no tab holds a gameplay lease. */
export async function withExclusiveGameplayLock<T>(
  operation: () => Promise<T>,
): Promise<
  | { acquired: false; reason: 'busy' | 'unavailable' }
  | { acquired: true; value: T }
> {
  if (!navigator.locks) return { acquired: false, reason: 'unavailable' }
  try {
    return await navigator.locks.request(
      gameplayLockName,
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => lock ? { acquired: true, value: await operation() } : { acquired: false, reason: 'busy' },
    )
  } catch {
    return { acquired: false, reason: 'unavailable' }
  }
}