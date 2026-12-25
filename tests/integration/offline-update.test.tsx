import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { App } from '../../src/app/App'
import {
  ACTIVATE_UPDATE_MESSAGE,
  CACHE_VERSION_REQUEST_MESSAGE,
  CACHE_VERSION_RESPONSE_MESSAGE,
  CLIENT_ACTIVITY_REQUEST_MESSAGE,
  CLIENT_ACTIVITY_RESPONSE_MESSAGE,
} from '../../src/offline/protocol'

class MockWorker extends EventTarget {
  postMessage = vi.fn((data: unknown, ports: MessagePort[] = []) => {
    if (typeof data === 'object' && data !== null && 'type' in data && data.type === CACHE_VERSION_REQUEST_MESSAGE) {
      ports[0]?.postMessage({ type: CACHE_VERSION_RESPONSE_MESSAGE, version: '1234567890abcdef' })
    }
  })
  state: ServiceWorkerState

  constructor(state: ServiceWorkerState) {
    super()
    this.state = state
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

it('protects active games, supports Later and explicit activation, and reloads only at a safe controller change', async () => {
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
    expect(screen.getByText(/Later hides this notice for the current app session only/i)).toBeVisible()
    expect(screen.getByText(/browser may activate the update after all tabs or windows controlled by the older worker close/i)).toBeVisible()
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

    waiting.postMessage.mockImplementationOnce(() => { throw new Error('temporary messaging failure') })
    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    expect(await screen.findByText(/could not be activated/i)).toBeVisible()
    expect(reload).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Update Now' }))
    await waitFor(() => expect(waiting.postMessage.mock.calls.filter(([data]) => (
      typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE
    ))).toHaveLength(2))
    expect(waiting.postMessage.mock.calls.filter(([data]) => (
      typeof data === 'object' && data !== null && 'type' in data && data.type === ACTIVATE_UPDATE_MESSAGE
    ))[1]?.[0]).toEqual({ type: ACTIVATE_UPDATE_MESSAGE })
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