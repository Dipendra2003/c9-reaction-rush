import { ACTIVATE_UPDATE_MESSAGE } from './protocol'

export type OfflineRegistrationStatus = 'idle' | 'registering' | 'registered' | 'unsupported' | 'error'

export interface OfflineLifecycleState {
  registration: OfflineRegistrationStatus
  updateWaiting: boolean
}

const listeners = new Set<(state: OfflineLifecycleState) => void>()
const observedRegistrations = new WeakSet<ServiceWorkerRegistration>()
const observedWorkers = new WeakSet<ServiceWorker>()
let state: OfflineLifecycleState = { registration: 'idle', updateWaiting: false }
let registrationTask: Promise<boolean> | undefined
let activationTask: Promise<boolean> | undefined
let waitingWorker: ServiceWorker | null = null

export function getOfflineLifecycleState(): OfflineLifecycleState {
  return state
}

export function subscribeOfflineLifecycle(listener: (state: OfflineLifecycleState) => void): () => void {
  listeners.add(listener)
  try {
    listener(state)
  } catch {
    // A subscriber must not interfere with service-worker lifecycle handling.
  }
  return () => listeners.delete(listener)
}

function publish(next: Partial<OfflineLifecycleState>) {
  const updated = { ...state, ...next }
  if (updated.registration === state.registration && updated.updateWaiting === state.updateWaiting) return

  state = updated
  for (const listener of listeners) {
    try {
      listener(state)
    } catch {
      // A subscriber must not interfere with service-worker lifecycle handling.
    }
  }
}

function observeWorker(
  registration: ServiceWorkerRegistration,
  worker: ServiceWorker,
  serviceWorker: ServiceWorkerContainer,
) {
  if (observedWorkers.has(worker)) return
  observedWorkers.add(worker)

  const checkState = () => {
    if (worker.state === 'installed' && serviceWorker.controller && registration.waiting === worker) {
      waitingWorker = worker
      publish({ updateWaiting: true })
    }

    if (worker.state === 'activated' || worker.state === 'redundant') {
      if (waitingWorker === worker) {
        waitingWorker = null
        publish({ updateWaiting: false })
      }
      worker.removeEventListener('statechange', checkState)
    }
  }

  worker.addEventListener('statechange', checkState)
  checkState()
}

function observeRegistration(registration: ServiceWorkerRegistration, serviceWorker: ServiceWorkerContainer) {
  if (observedRegistrations.has(registration)) return
  observedRegistrations.add(registration)

  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    if (installing) observeWorker(registration, installing, serviceWorker)
  })

  const waiting = registration.waiting
  if (waiting) {
    waitingWorker = waiting
    publish({ updateWaiting: true })
    observeWorker(registration, waiting, serviceWorker)
  }

  if (registration.installing) observeWorker(registration, registration.installing, serviceWorker)
}

function waitForActivation(worker: ServiceWorker): Promise<boolean> {
  if (worker.state === 'activated' || worker.state === 'redundant') return Promise.resolve(worker.state === 'activated')

  return new Promise((resolve) => {
    const checkState = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', checkState)
        resolve(worker.state === 'activated')
      }
    }
    worker.addEventListener('statechange', checkState)
    checkState()
  })
}

/** Ask the waiting worker to activate, then resolve only after it controls this page. */
export function activateWaitingUpdate(): Promise<boolean> {
  if (activationTask) return activationTask

  const serviceWorker = 'serviceWorker' in navigator ? navigator.serviceWorker : null
  const worker = waitingWorker
  const previousController = serviceWorker?.controller
  if (!serviceWorker || !worker || !previousController) return Promise.resolve(false)

  activationTask = Promise.resolve().then(() => new Promise<boolean>((resolve) => {
    let settled = false
    const timeout = window.setTimeout(() => finish(false), 15_000)
    const finish = (activated: boolean) => {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      serviceWorker.removeEventListener('controllerchange', onControllerChange)
      worker.removeEventListener('statechange', onWorkerStateChange)
      if (!activated) activationTask = undefined
      resolve(activated)
    }
    const onControllerChange = () => {
      if (serviceWorker.controller === worker && serviceWorker.controller !== previousController) finish(true)
    }
    const onWorkerStateChange = () => {
      if (worker.state === 'redundant') finish(false)
    }

    serviceWorker.addEventListener('controllerchange', onControllerChange)
    worker.addEventListener('statechange', onWorkerStateChange)
    try {
      worker.postMessage({ type: ACTIVATE_UPDATE_MESSAGE })
      onControllerChange()
      onWorkerStateChange()
    } catch {
      finish(false)
    }
  }))

  return activationTask
}

async function startRegistration(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) {
    publish({ registration: 'unsupported' })
    return false
  }

  publish({ registration: 'registering' })
  try {
    const serviceWorker = navigator.serviceWorker
    const registration = await serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { type: 'module' })
    observeRegistration(registration, serviceWorker)
    publish({ registration: 'registered' })

    if (registration.active) return true
    const worker = registration.installing ?? registration.waiting
    return worker ? waitForActivation(worker) : false
  } catch {
    publish({ registration: 'error' })
    return false
  }
}

/** A failed installation should never prevent the online shell from opening. */
export function registerOffline(): Promise<boolean> {
  registrationTask ??= Promise.resolve().then(startRegistration)
  return registrationTask
}
