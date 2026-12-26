import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { OfflineUpdateNotice, type OfflineUpdateNoticeStatus } from '../../src/components/OfflineUpdateNotice'
import {
  ACTIVATION_RESPONSE_MESSAGE,
  ACTIVATE_UPDATE_MESSAGE,
  CACHE_VERSION_REQUEST_MESSAGE,
  CACHE_VERSION_RESPONSE_MESSAGE,
  CLIENT_ACTIVITY_REQUEST_MESSAGE,
  CLIENT_ACTIVITY_RESPONSE_MESSAGE,
} from '../../src/offline/protocol'

class MockWorker extends EventTarget {
  activationResponse: string | null = 'accepted'
  activationPort: MessagePort | undefined
  postMessage = vi.fn((data: unknown, ports: MessagePort[] = []) => {
    if (typeof data === 'object' && data !== null && 'type' in data && data.type === CACHE_VERSION_REQUEST_MESSAGE) {
      ports[0]?.postMessage({ type: CACHE_VERSION_RESPONSE_MESSAGE, version: '1234567890abcdef' })
    }
    if (typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE) {
      this.activationPort = ports[0]
      if (this.activationResponse) this.respondToActivation(this.activationResponse)
    }
  })
  state: ServiceWorkerState

  constructor(state: ServiceWorkerState) {
    super()
    this.state = state
  }

  respondToActivation(status: string) {
    const response = status === 'accepted' || status === 'failed'
      ? { status }
      : { status: 'blocked', reason: status }
    this.activationPort?.postMessage({ type: ACTIVATION_RESPONSE_MESSAGE, ...response })
  }
}

function makeRegistration(active: MockWorker) {
  const registration = Object.assign(new EventTarget(), {
    active,
    installing: null as MockWorker | null,
    waiting: null as MockWorker | null,
  })
  let controller: MockWorker | null = active
  const serviceWorker = Object.assign(new EventTarget(), {
    register: vi.fn().mockResolvedValue(registration),
  })
  Object.defineProperty(serviceWorker, 'controller', { get: () => controller })
  return {
    registration,
    serviceWorker,
    setController(worker: MockWorker) { controller = worker },
  }
}

it('renders distinct update request, safety, activation, communication, and timeout messages', () => {
  const statuses: [OfflineUpdateNoticeStatus, RegExp][] = [
    ['requested', /update requested. checking other tabs/i],
    ['checking', /checking other tabs for active gameplay/i],
    ['blocked-gameplay', /another tab has an active game/i],
    ['blocked-unknown', /older update worker reported a safety block without details/i],
    ['client-unresponsive', /another tab is unresponsive or running an incompatible version/i],
    ['activating', /safety checks passed. activating the update/i],
    ['activated', /update is installed. reloading now/i],
    ['communication-failure', /could not communicate with the waiting update worker/i],
    ['timeout', /timed out waiting for the update worker or controller change/i],
    ['stale-worker', /waiting update changed before activation/i],
  ]
  const props = { gameplayActive: false, updateWaiting: true, onLater: vi.fn(), onUpdateNow: vi.fn() }
  const view = render(<OfflineUpdateNotice {...props} status="idle" />)

  for (const [status, message] of statuses) {
    view.rerender(<OfflineUpdateNotice {...props} status={status} />)
    expect(screen.getByRole('status')).toHaveTextContent(message)
  }

  view.rerender(<OfflineUpdateNotice {...props} status="stale-worker" updateWaiting={false} />)
  expect(screen.getByRole('complementary', { name: 'Update changed' })).toBeVisible()
  expect(screen.queryByRole('complementary', { name: 'New game version available' })).toBeNull()
})

it('clears stale update availability and restores retry when a replacement worker is waiting', async () => {
  vi.resetModules()
  const { App } = await import('../../src/app/App')
  const user = userEvent.setup()
  window.history.replaceState(null, '', '#/')
  const active = new MockWorker('activated')
  const workerApi = makeRegistration(active)
  let releaseUpdate: (() => void) | undefined
  vi.stubEnv('PROD', true)
  vi.stubGlobal('navigator', {
    serviceWorker: workerApi.serviceWorker,
    locks: {
      request: (_name: string, options: LockOptions, callback: (lock: Lock | null) => unknown) => {
        if (options.mode === 'exclusive') {
          return new Promise<unknown>((resolve) => {
            releaseUpdate = () => { resolve(callback({} as Lock)) }
          })
        }
        return Promise.resolve(callback({} as Lock))
      },
    },
  })
  const reload = vi.fn()
  const app = render(<App reload={reload} />)

  try {
    await waitFor(() => expect(app.container.querySelector('.app')).toHaveAttribute('data-offline-registration', 'registered'))

    function installWaitingWorker(worker: MockWorker) {
      workerApi.registration.installing = worker
      act(() => {
        workerApi.registration.dispatchEvent(new Event('updatefound'))
      })
      workerApi.registration.installing = null
      workerApi.registration.waiting = worker
      worker.state = 'installed'
      act(() => {
        worker.dispatchEvent(new Event('statechange'))
      })
    }

    const stale = new MockWorker('installing')
    installWaitingWorker(stale)
    expect(await screen.findByRole('complementary', { name: 'New game version available' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(releaseUpdate).toBeDefined()

    await act(async () => {
      workerApi.registration.waiting = null
      stale.state = 'redundant'
      stale.dispatchEvent(new Event('statechange'))
      releaseUpdate?.()
      await Promise.resolve()
    })

    const staleNotice = await screen.findByRole('complementary', { name: 'Update changed' })
    expect(within(staleNotice).getByRole('status')).toHaveTextContent(/waiting update changed before activation/i)
    expect(screen.queryByRole('complementary', { name: 'New game version available' })).toBeNull()

    const replacement = new MockWorker('installing')
    installWaitingWorker(replacement)
    expect(await screen.findByRole('complementary', { name: 'New game version available' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Update Now' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(releaseUpdate).toBeDefined()
    await act(async () => {
      releaseUpdate?.()
      await Promise.resolve()
      await Promise.resolve()
    })
    await waitFor(() => expect(replacement.postMessage).toHaveBeenCalledWith(
      { type: ACTIVATE_UPDATE_MESSAGE },
      expect.any(Array),
    ))

    await act(async () => {
      workerApi.registration.waiting = null
      workerApi.setController(replacement)
      replacement.state = 'activated'
      workerApi.serviceWorker.dispatchEvent(new Event('controllerchange'))
      replacement.dispatchEvent(new Event('statechange'))
      await Promise.resolve()
    })
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
  } finally {
    app.unmount()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
}, 20_000)

it('protects active games, supports Later and explicit activation, and reloads only at a safe controller change', async () => {
  vi.resetModules()
  const { App } = await import('../../src/app/App')
  const user = userEvent.setup()
  const dialogPrototype = HTMLDialogElement.prototype
  const originalShowModal = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal')
  const originalClose = Object.getOwnPropertyDescriptor(dialogPrototype, 'close')
  Object.defineProperty(dialogPrototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) { this.setAttribute('open', '') },
  })
  Object.defineProperty(dialogPrototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) { this.removeAttribute('open') },
  })
  window.history.replaceState(null, '', '#/reaction-test')
  const active = new MockWorker('activated')
  const workerApi = makeRegistration(active)
  vi.stubEnv('PROD', true)
  vi.stubGlobal('navigator', {
    serviceWorker: workerApi.serviceWorker,
    locks: { request: (_name: string, _options: LockOptions, callback: (lock: Lock | null) => unknown) => Promise.resolve(callback({} as Lock)) },
  })
  const reload = vi.fn()

  const retainedStorage = new Map([
    ['c9-reaction-rush:settings:v1', JSON.stringify({ sound: true, reducedMotion: false })],
    ['c9-reaction-rush:leaderboard:v1', 'preserve-individual-records'],
    ['c9-reaction-rush:event-leaderboard:v1', 'preserve-event-records'],
    ['c9-reaction-rush:guest-sequence:v1', '17'],
  ])
  for (const [key, value] of retainedStorage) localStorage.setItem(key, value)

  const app = render(<App reload={reload} />)
  try {
    await waitFor(() => expect(app.container.querySelector('.app')).toHaveAttribute('data-offline-registration', 'registered'))

    async function startGame(label: string, buttonName: string) {
      const nameField = screen.queryByLabelText('Nickname (optional)')
      if (nameField) await user.type(nameField, label)
      await user.click(await screen.findByRole('button', { name: buttonName }))
    }
    function queryActivity(requestId: string) {
      const responsePort = { postMessage: vi.fn() }
      const event = new MessageEvent('message', {
        data: { type: CLIENT_ACTIVITY_REQUEST_MESSAGE, requestId },
      })
      Object.defineProperty(event, 'ports', { value: [responsePort] })
      act(() => { workerApi.serviceWorker.dispatchEvent(event) })
      return responsePort.postMessage
    }
    async function returnToArcade() {
      await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Arcade' }))
    }
    async function expectBlockedUntilExit() {
      await waitFor(() => expect(screen.getByRole('button', { name: 'Update Now' })).toBeDisabled())
      await returnToArcade()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Update Now' })).toBeEnabled())
    }

    await startGame('Reaction Player', 'Start challenge')
    expect(queryActivity('reaction-active')).toHaveBeenCalledWith({
      type: CLIENT_ACTIVITY_RESPONSE_MESSAGE,
      requestId: 'reaction-active',
      active: true,
    })
    const waiting = new MockWorker('installing')
    workerApi.registration.installing = waiting
    await act(async () => {
      await Promise.resolve()
      workerApi.registration.dispatchEvent(new Event('updatefound'))
    })
    workerApi.registration.installing = null
    workerApi.registration.waiting = waiting
    waiting.state = 'installed'
    await act(async () => {
      await Promise.resolve()
      waiting.dispatchEvent(new Event('statechange'))
    })
    expect(await screen.findByRole('complementary', { name: 'New game version available' })).toBeVisible()
    expect(screen.queryByText(/Later hides this notice for the current app session only/i)).toBeNull()
    await expectBlockedUntilExit()
    expect(queryActivity('reaction-idle')).toHaveBeenCalledWith({
      type: CLIENT_ACTIVITY_RESPONSE_MESSAGE,
      requestId: 'reaction-idle',
      active: false,
    })

    await user.click(screen.getByRole('link', { name: 'Play Precision Tap' }))
    await startGame('Precision Player', 'Start challenge')
    await expectBlockedUntilExit()

    await user.click(screen.getByRole('link', { name: 'Play Memory Flash' }))
    await startGame('Memory Player', 'Start challenge')
    await expectBlockedUntilExit()

    await user.click(screen.getByRole('link', { name: 'Play Event Challenge' }))
    await user.click(await screen.findByRole('button', { name: 'Start Challenge' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Update Now' })).toBeDisabled())
    const eventNameField = screen.queryByLabelText('Nickname (optional)')
    if (eventNameField) await user.type(eventNameField, 'Event Player')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Start Reaction Test' }))
    await user.click(screen.getByRole('button', { name: 'Exit event' }))
    await user.click(screen.getByRole('button', { name: 'End run' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Update Now' })).toBeEnabled())

    await user.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('complementary', { name: 'New game version available' })).toBeNull()
    expect(waiting.postMessage.mock.calls.filter(([data]) => (
      typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE
    ))).toHaveLength(0)
    expect(reload).not.toHaveBeenCalled()

    app.unmount()
    const nextSession = render(<App reload={reload} />)
    expect(await screen.findByRole('complementary', { name: 'New game version available' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Return to Arcade' }))

    waiting.activationResponse = 'blocked-gameplay'
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(await screen.findByText(/another tab has an active game/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    waiting.activationResponse = 'client-unresponsive'
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(await screen.findByText(/another tab is unresponsive or running an incompatible version/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    waiting.activationResponse = null
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(await screen.findByText(/checking other tabs for active gameplay. your current version remains available/i)).toBeVisible()
    waiting.respondToActivation('blocked-gameplay')
    expect(await screen.findByText(/another tab has an active game/i)).toBeVisible()

    waiting.postMessage.mockImplementationOnce(() => { throw new Error('temporary messaging failure') })
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(await screen.findByText(/could not communicate with the waiting update worker/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    waiting.activationResponse = 'accepted'
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    await waitFor(() => expect(waiting.postMessage.mock.calls.filter(([data]) => (
      typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE
    ))).toHaveLength(5))
    expect(waiting.postMessage.mock.calls.filter(([data]) => (
      typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE
    ))[4]?.[0]).toEqual({ type: ACTIVATE_UPDATE_MESSAGE })
    expect(await screen.findByText(/safety checks passed. activating the update/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    await user.click(screen.getByRole('link', { name: 'Play Memory Flash' }))
    await startGame('Safe Reload Player', 'Start challenge')
    waiting.state = 'activated'
    workerApi.setController(waiting)
    await act(async () => {
      await Promise.resolve()
      waiting.dispatchEvent(new Event('statechange'))
      workerApi.serviceWorker.dispatchEvent(new Event('controllerchange'))
    })
    expect(await screen.findByText(/finish or exit your current game to safely reload/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    await returnToArcade()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    await act(async () => {
      await Promise.resolve()
      workerApi.serviceWorker.dispatchEvent(new Event('controllerchange'))
    })
    expect(reload).toHaveBeenCalledTimes(1)
    expect(Object.fromEntries(retainedStorage)).toEqual(Object.fromEntries(
      [...retainedStorage.keys()].map((key) => [key, localStorage.getItem(key)]),
    ))
    nextSession.unmount()
  } finally {
    app.unmount()
    if (originalShowModal) Object.defineProperty(dialogPrototype, 'showModal', originalShowModal)
    else Reflect.deleteProperty(dialogPrototype, 'showModal')
    if (originalClose) Object.defineProperty(dialogPrototype, 'close', originalClose)
    else Reflect.deleteProperty(dialogPrototype, 'close')
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
}, 20_000)