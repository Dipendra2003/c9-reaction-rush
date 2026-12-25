import {
  ACTIVATION_RESPONSE_MESSAGE,
  ACTIVATE_UPDATE_MESSAGE,
  CACHE_VERSION_REQUEST_MESSAGE,
  CACHE_VERSION_RESPONSE_MESSAGE,
} from './protocol'

export type OfflineRegistrationStatus = 'idle' | 'registering' | 'registered' | 'unsupported' | 'error'
export type OfflineWorkerState = 'active' | 'active-uncontrolled' | 'installing' | 'unavailable'

export interface OfflineLifecycleState {
  registration: OfflineRegistrationStatus
  updateWaiting: boolean
  activeWorkerState: OfflineWorkerState
  activeCacheVersion: string | null
  waitingCacheVersion: string | null
}

const listeners = new Set<(state: OfflineLifecycleState) => void>()
const observedRegistrations = new WeakSet<ServiceWorkerRegistration>()
const observedWorkers = new WeakSet<ServiceWorker>()
const observedContainers = new WeakSet<ServiceWorkerContainer>()
let state: OfflineLifecycleState = {
  registration: 'idle',
  updateWaiting: false,
  activeWorkerState: 'unavailable',
  activeCacheVersion: null,
  waitingCacheVersion: null,
}
let registrationTask: Promise<boolean> | undefined
let activationTask: Promise<boolean> | undefined
let waitingWorker: ServiceWorker | null = null
let versionRefresh = 0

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
  if (
    updated.registration === state.registration &&
    updated.updateWaiting === state.updateWaiting &&
    updated.activeWorkerState === state.activeWorkerState &&
    updated.activeCacheVersion === state.activeCacheVersion &&
    updated.waitingCacheVersion === state.waitingCacheVersion
  ) return

  state = updated
  for (const listener of listeners) {
    try {
      listener(state)
    } catch {
      // A subscriber must not interfere with service-worker lifecycle handling.
    }
  }
}

export function readWorkerCacheVersion(worker: ServiceWorker, timeoutMs = 2_000): Promise<string | null> {
  if (typeof MessageChannel === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    let channel: MessageChannel | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined
    let settled = false
    const finish = (version: string | null) => {
      if (settled) return
      settled = true
      if (timeout !== undefined) clearTimeout(timeout)
      channel?.port1.close()
      resolve(version)
    }
    try {
      channel = new MessageChannel()
      timeout = setTimeout(() => finish(null), timeoutMs)
      channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (
          typeof data === 'object' && data !== null && 'type' in data &&
          data.type === CACHE_VERSION_RESPONSE_MESSAGE && 'version' in data &&
          typeof data.version === 'string' && /^[a-f0-9]{16}$/.test(data.version)
        ) finish(data.version)
        else finish(null)
      }
      worker.postMessage({ type: CACHE_VERSION_REQUEST_MESSAGE }, [channel.port2])
    } catch {
      finish(null)
    }
  })
}

function refreshRegistration(registration: ServiceWorkerRegistration, serviceWorker: ServiceWorkerContainer) {
  const controller = serviceWorker.controller
  const active = controller ?? registration.active
  const waiting = controller && registration.waiting?.state === 'installed' ? registration.waiting : null
  const request = ++versionRefresh
  if (waitingWorker && waitingWorker !== waiting) waitingWorker = null
  if (waiting) waitingWorker = waiting
  publish({
    activeWorkerState: active?.state === 'activated'
      ? controller === active ? 'active' : 'active-uncontrolled'
      : registration.installing ? 'installing' : 'unavailable',
    updateWaiting: waiting !== null,
    activeCacheVersion: null,
    waitingCacheVersion: null,
  })

  void Promise.all([
    controller ? readWorkerCacheVersion(controller) : Promise.resolve(null),
    waiting ? readWorkerCacheVersion(waiting) : Promise.resolve(null),
  ]).then(([activeCacheVersion, waitingCacheVersion]) => {
    if (request !== versionRefresh) return
    publish({ activeCacheVersion, waitingCacheVersion })
  })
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
    refreshRegistration(registration, serviceWorker)
  }

  worker.addEventListener('statechange', checkState)
  checkState()
}

function observeRegistration(registration: ServiceWorkerRegistration, serviceWorker: ServiceWorkerContainer) {
  if (observedRegistrations.has(registration)) return
  observedRegistrations.add(registration)

  if (!observedContainers.has(serviceWorker)) {
    observedContainers.add(serviceWorker)
    serviceWorker.addEventListener('controllerchange', () => refreshRegistration(registration, serviceWorker))
  }

  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    if (installing) observeWorker(registration, installing, serviceWorker)
    refreshRegistration(registration, serviceWorker)
  })

  const waiting = registration.waiting
  if (waiting) {
    observeWorker(registration, waiting, serviceWorker)
  }

  if (registration.installing) observeWorker(registration, registration.installing, serviceWorker)
  refreshRegistration(registration, serviceWorker)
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
      channel?.port1.close()
      if (!activated) activationTask = undefined
      resolve(activated)
    }
    let channel: MessageChannel | undefined
    const onControllerChange = () => {
      if (serviceWorker.controller === worker && serviceWorker.controller !== previousController) finish(true)
    }
    const onWorkerStateChange = () => {
      if (worker.state === 'redundant') finish(false)
    }

    serviceWorker.addEventListener('controllerchange', onControllerChange)
    worker.addEventListener('statechange', onWorkerStateChange)
    try {
      channel = new MessageChannel()
      channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (
          typeof data === 'object' && data !== null && 'type' in data &&
          data.type === ACTIVATION_RESPONSE_MESSAGE && 'status' in data &&
          (data.status === 'blocked' || data.status === 'failed')
        ) finish(false)
      }
      if (!channel) throw new Error('MessageChannel is unavailable')
      worker.postMessage({ type: ACTIVATE_UPDATE_MESSAGE }, [channel.port2])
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
    publish({ registration: 'unsupported', activeWorkerState: 'unavailable', activeCacheVersion: null, waitingCacheVersion: null })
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
    publish({ registration: 'error', activeWorkerState: 'unavailable', activeCacheVersion: null, waitingCacheVersion: null })
    return false
  }
}

/** A failed installation should never prevent the online shell from opening. */
export function registerOffline(): Promise<boolean> {
  registrationTask ??= Promise.resolve().then(startRegistration)
  return registrationTask
}
