import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OfflineLifecycleState } from '../../src/offline/register'
import {
  ACTIVATION_RESPONSE_MESSAGE,
  ACTIVATE_UPDATE_MESSAGE,
  CACHE_VERSION_REQUEST_MESSAGE,
  CACHE_VERSION_RESPONSE_MESSAGE,
  handleActivationMessage,
  handleCacheVersionRequest,
} from '../../src/offline/protocol'

type OfflineModule = typeof import('../../src/offline/register')

function hasMessageType(data: unknown, type: string) {
  return typeof data === 'object' && data !== null && 'type' in data && data.type === type
}

class TestMessageChannel {
  static instances: TestMessageChannel[] = []
  port1 = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    close: vi.fn(),
  }
  port2 = {
    postMessage: (data: unknown) => queueMicrotask(() => this.port1.onmessage?.({ data })),
    close: vi.fn(),
  }

  constructor() {
    TestMessageChannel.instances.push(this)
  }
}

class MockWorker extends EventTarget {
  skipWaiting = vi.fn()
  activationResponse: string | null = 'accepted'
  postMessage = vi.fn((data: unknown, ports: MessagePort[] = []) => {
    if (hasMessageType(data, CACHE_VERSION_REQUEST_MESSAGE)) {
      ports[0]?.postMessage({ type: CACHE_VERSION_RESPONSE_MESSAGE, version: '1234567890abcdef' })
    }
    if (hasMessageType(data, ACTIVATE_UPDATE_MESSAGE) && this.activationResponse) {
      const response = this.activationResponse === 'legacy-blocked'
        ? { status: 'blocked' }
        : this.activationResponse === 'accepted' || this.activationResponse === 'failed'
          ? { status: this.activationResponse }
          : { status: 'blocked', reason: this.activationResponse }
      ports[0]?.postMessage({ type: ACTIVATION_RESPONSE_MESSAGE, ...response })
    }
  })
  state: ServiceWorkerState

  constructor(state: ServiceWorkerState) {
    super()
    this.state = state
  }

  changeState(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

interface MockRegistration extends EventTarget {
  active: MockWorker | null
  installing: MockWorker | null
  waiting: MockWorker | null
}

function mockRegistration(options: {
  active?: MockWorker | null
  installing?: MockWorker | null
  waiting?: MockWorker | null
} = {}) {
  return Object.assign(new EventTarget(), {
    active: options.active ?? null,
    installing: options.installing ?? null,
    waiting: options.waiting ?? null,
  })
}

function mockServiceWorker(registration: MockRegistration, controller: MockWorker | null = null) {
  const register = vi.fn().mockResolvedValue(registration)
  const container = Object.assign(new EventTarget(), {
    register,
    get controller() {
      return controller
    },
  }) as unknown as ServiceWorkerContainer
  vi.stubGlobal('navigator', { serviceWorker: container })
  return { container, register }
}

let offline: OfflineModule

beforeEach(async () => {
  vi.resetModules()
  vi.stubGlobal('MessageChannel', TestMessageChannel)
  offline = await import('../../src/offline/register')
})

afterEach(() => vi.unstubAllGlobals())

describe('offline startup', () => {
  it('degrades gracefully without service worker support', async () => {
    await expect(offline.registerOffline()).resolves.toBe(false)
    expect(offline.getOfflineLifecycleState().registration).toBe('unsupported')
  })

  it('does not report readiness when the browser discards an installing worker', async () => {
    // Registration can resolve before the browser has finished installing the cache.
    const worker = new MockWorker('installing')
    const removal = vi.spyOn(worker, 'removeEventListener')
    const registration = mockRegistration({ installing: worker })
    mockServiceWorker(registration)

    const readiness = offline.registerOffline()
    await Promise.resolve()
    worker.changeState('redundant')

    await expect(readiness).resolves.toBe(false)
    expect(removal).toHaveBeenCalledWith('statechange', expect.any(Function))
    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(false)
  })

  it('does not report the first installation as an application update', async () => {
    const worker = new MockWorker('installing')
    const registration = mockRegistration({ installing: worker })
    mockServiceWorker(registration)

    const readiness = offline.registerOffline()
    await Promise.resolve()
    registration.installing = null
    registration.waiting = worker
    worker.changeState('installed')

    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(false)
    worker.changeState('activated')
    await expect(readiness).resolves.toBe(true)
  })

  it('detects an already waiting worker when registration starts', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    const registration = mockRegistration({ active, waiting })
    mockServiceWorker(registration, active)

    await expect(offline.registerOffline()).resolves.toBe(true)
    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(true)
  })

  it('requests activation once and resolves only after the expected worker controls this page', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    const registration = mockRegistration({ active, waiting })
    let controller: MockWorker | null = active
    const serviceWorker = Object.assign(new EventTarget(), {
      register: vi.fn().mockResolvedValue(registration),
    })
    Object.defineProperty(serviceWorker, 'controller', { get: () => controller })
    vi.stubGlobal('navigator', { serviceWorker })

    await expect(offline.registerOffline()).resolves.toBe(true)
    const activation = offline.activateWaitingUpdate()
    const duplicateActivation = offline.activateWaitingUpdate()
    await Promise.resolve()

    expect(duplicateActivation).toBe(activation)
    const activationMessages = waiting.postMessage.mock.calls.filter(([data]) => hasMessageType(data, ACTIVATE_UPDATE_MESSAGE))
    expect(activationMessages).toHaveLength(1)
    expect(activationMessages[0]?.[0]).toEqual({ type: ACTIVATE_UPDATE_MESSAGE })
    expect(activationMessages[0]?.[1]).toHaveLength(1)
    expect(waiting.skipWaiting).not.toHaveBeenCalled()

    controller = waiting
    serviceWorker.dispatchEvent(new Event('controllerchange'))
    await expect(activation).resolves.toBe('activated')
  })

  it('reports message delivery failure and redundant workers without activating them', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    const registration = mockRegistration({ active, waiting })
    const { container } = mockServiceWorker(registration, active)
    await offline.registerOffline()

    waiting.postMessage.mockImplementation(() => { throw new Error('message failed') })
    await expect(offline.activateWaitingUpdate()).resolves.toBe('communication-failure')
    waiting.postMessage.mockImplementation(() => undefined)

    const activation = offline.activateWaitingUpdate()
    await Promise.resolve()
    waiting.changeState('redundant')
    await expect(activation).resolves.toBe('stale-worker')
    expect(container.controller).toBe(active)
  })

  it('revalidates registration.waiting immediately before sending the activation request', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    const registration = mockRegistration({ active, waiting })
    mockServiceWorker(registration, active)
    await offline.registerOffline()

    registration.waiting = null
    await expect(offline.activateWaitingUpdate()).resolves.toBe('stale-worker')
    expect(waiting.postMessage.mock.calls.some(([data]) => hasMessageType(data, ACTIVATE_UPDATE_MESSAGE))).toBe(false)
    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(false)
  })

  it('maps a legacy blocked response without a reason to blocked-unknown', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    waiting.activationResponse = 'legacy-blocked'
    const registration = mockRegistration({ active, waiting })
    mockServiceWorker(registration, active)
    await offline.registerOffline()

    await expect(offline.activateWaitingUpdate()).resolves.toBe('blocked-unknown')
  })

  it('maps a worker failed response to communication-failure', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    waiting.activationResponse = 'failed'
    const registration = mockRegistration({ active, waiting })
    mockServiceWorker(registration, active)
    await offline.registerOffline()

    await expect(offline.activateWaitingUpdate()).resolves.toBe('communication-failure')
  })

  it('returns a worker safety refusal immediately without waiting for controllerchange', async () => {
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    waiting.activationResponse = 'blocked-gameplay'
    const registration = mockRegistration({ active, waiting })
    mockServiceWorker(registration, active)
    await offline.registerOffline()

    await expect(offline.activateWaitingUpdate()).resolves.toBe('blocked-gameplay')
    expect(waiting.skipWaiting).not.toHaveBeenCalled()
  })

  it('times out cleanly and permits a later retry to activate', async () => {
    vi.useFakeTimers()
    const active = new MockWorker('activated')
    const waiting = new MockWorker('installed')
    const registration = mockRegistration({ active, waiting })
    let controller: MockWorker | null = active
    const serviceWorker = Object.assign(new EventTarget(), {
      register: vi.fn().mockResolvedValue(registration),
    })
    Object.defineProperty(serviceWorker, 'controller', { get: () => controller })
    const removeServiceWorkerListener = vi.spyOn(serviceWorker, 'removeEventListener')
    const removeWorkerListener = vi.spyOn(waiting, 'removeEventListener')
    vi.stubGlobal('navigator', { serviceWorker })

    try {
      await offline.registerOffline()
      const channelCount = TestMessageChannel.instances.length
      const timedOut = offline.activateWaitingUpdate()
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(15_000)
      await expect(timedOut).resolves.toBe('timeout')
      const attemptChannel = TestMessageChannel.instances[channelCount]
      expect(attemptChannel?.port1.close).toHaveBeenCalledOnce()
      expect(attemptChannel?.port2.close).toHaveBeenCalledOnce()
      expect(removeServiceWorkerListener).toHaveBeenCalledWith('controllerchange', expect.any(Function))
      expect(removeWorkerListener).toHaveBeenCalledWith('statechange', expect.any(Function))

      const retry = offline.activateWaitingUpdate()
      await vi.advanceTimersByTimeAsync(0)
      controller = waiting
      serviceWorker.dispatchEvent(new Event('controllerchange'))
      await expect(retry).resolves.toBe('activated')
    } finally {
      vi.useRealTimers()
    }
  })

  it('only asks the worker to skip waiting after an explicit safe activation request', async () => {
    const skipWaiting = vi.fn().mockResolvedValue(undefined)
    const activations: Promise<void>[] = []
    const waitUntil = (activation: Promise<void>) => activations.push(activation)
    const respond = vi.fn()

    handleActivationMessage({ type: 'OTHER_MESSAGE' }, waitUntil, skipWaiting)
    expect(skipWaiting).not.toHaveBeenCalled()
    expect(activations).toHaveLength(0)
    handleActivationMessage({ type: ACTIVATE_UPDATE_MESSAGE }, waitUntil, skipWaiting, () => Promise.resolve('blocked-gameplay'), respond)
    await activations[0]
    expect(skipWaiting).not.toHaveBeenCalled()
    expect(respond).toHaveBeenLastCalledWith({ status: 'blocked', reason: 'blocked-gameplay' })

    handleActivationMessage({ type: ACTIVATE_UPDATE_MESSAGE }, waitUntil, skipWaiting, () => Promise.resolve('safe'), respond)
    await activations[1]
    expect(skipWaiting).toHaveBeenCalledTimes(1)
    expect(respond).toHaveBeenLastCalledWith({ status: 'accepted' })
  })

  it('answers cache-version requests with the worker build hash', () => {
    const respond = vi.fn()
    expect(handleCacheVersionRequest(
      { type: 'C9_REACTION_RUSH_GET_CACHE_VERSION' },
      '0123456789abcdef',
      respond,
    )).toBe(true)
    expect(respond).toHaveBeenCalledWith({ type: 'C9_REACTION_RUSH_CACHE_VERSION', version: '0123456789abcdef' })
    expect(handleCacheVersionRequest({ type: 'OTHER_MESSAGE' }, '0123456789abcdef', respond)).toBe(false)
  })

  it('detects a newly installed worker after updatefound and leaves the active worker in control', async () => {
    const active = new MockWorker('activated')
    const registration = mockRegistration({ active })
    const { container: serviceWorker } = mockServiceWorker(registration, active)

    await expect(offline.registerOffline()).resolves.toBe(true)
    const installing = new MockWorker('installing')
    registration.installing = installing
    registration.dispatchEvent(new Event('updatefound'))
    registration.installing = null
    registration.waiting = installing
    installing.changeState('installed')

    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(true)
    expect(offline.getOfflineLifecycleState().registration).toBe('registered')
    expect(installing.skipWaiting).not.toHaveBeenCalled()
    expect(serviceWorker.controller).toBe(active)
  })

  it('does not report a failed installing worker as a waiting update', async () => {
    const active = new MockWorker('activated')
    const registration = mockRegistration({ active })
    mockServiceWorker(registration, active)
    await offline.registerOffline()

    const installing = new MockWorker('installing')
    registration.installing = installing
    registration.dispatchEvent(new Event('updatefound'))
    registration.installing = null
    installing.changeState('redundant')

    expect(offline.getOfflineLifecycleState().updateWaiting).toBe(false)
  })

  it('handles registration failures without throwing', async () => {
    const container = Object.assign(new EventTarget(), {
      register: vi.fn().mockRejectedValue(new Error('registration failed')),
    })
    vi.stubGlobal('navigator', { serviceWorker: container })

    await expect(offline.registerOffline()).resolves.toBe(false)
    expect(offline.getOfflineLifecycleState().registration).toBe('error')
  })

  it('notifies each subscriber once and stops notifying after unsubscribe', async () => {
    const active = new MockWorker('activated')
    const registration = mockRegistration({ active })
    const { register } = mockServiceWorker(registration, active)
    const first = vi.fn<(snapshot: OfflineLifecycleState) => void>()
    const second = vi.fn<(snapshot: OfflineLifecycleState) => void>()
    const unsubscribeFirst = offline.subscribeOfflineLifecycle(first)
    const unsubscribeSecond = offline.subscribeOfflineLifecycle(second)
    first.mockClear()
    second.mockClear()

    const readiness = offline.registerOffline()
    expect(offline.registerOffline()).toBe(readiness)
    await readiness
    const installing = new MockWorker('installing')
    registration.installing = installing
    registration.dispatchEvent(new Event('updatefound'))
    registration.installing = null
    registration.waiting = installing
    installing.changeState('installed')

    const waitingNotifications = (listener: typeof first) => listener.mock.calls.filter(([snapshot]) => snapshot.updateWaiting)
    expect(waitingNotifications(first)).toHaveLength(1)
    expect(waitingNotifications(second)).toHaveLength(1)
    unsubscribeFirst()
    const firstCallCount = first.mock.calls.length
    const secondCallCount = second.mock.calls.length
    installing.changeState('redundant')
    expect(waitingNotifications(first)).toHaveLength(1)
    expect(waitingNotifications(second)).toHaveLength(1)
    expect(first).toHaveBeenCalledTimes(firstCallCount)
    expect(second).toHaveBeenCalledTimes(secondCallCount + 1)
    unsubscribeSecond()
    expect(await offline.registerOffline()).toBe(true)
    expect(register).toHaveBeenCalledTimes(1)
  })
})
