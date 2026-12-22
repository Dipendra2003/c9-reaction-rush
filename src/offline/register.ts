/** A failed installation should never prevent the online shell from opening. */
export async function registerOffline(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false

  try {
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      type: 'module',
    })
    if (registration.active) return true
    const worker = registration.installing ?? registration.waiting
    if (!worker) return false

    return await new Promise<boolean>((resolve) => {
      const checkState = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', checkState)
          resolve(worker.state === 'activated')
        }
      }
      worker.addEventListener('statechange', checkState)
      checkState()
    })
  } catch {
    return false
  }
}
