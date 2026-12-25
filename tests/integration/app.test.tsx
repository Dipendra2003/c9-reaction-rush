import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '../../src/app/App'
import { ErrorBoundary } from '../../src/components/ErrorBoundary'
import { recordScore } from '../../src/features/leaderboard/leaderboard'
import { readSettings } from '../../src/features/settings/settings'
import { GameSession } from '../../src/game/session'
import { APP_BUILD_ID, APP_VERSION } from '../../src/app/buildInfo'

describe('arcade shell', () => {
  it('offers three playable modes without creating scores', () => {
    render(<App />)
    expect(screen.getByLabelText(`Version ${APP_VERSION}`)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Play Reaction Test' })).toHaveAttribute('href', '#/reaction-test')
    expect(screen.getByRole('link', { name: 'Play Precision Tap' })).toHaveAttribute('href', '#/precision-tap')
    expect(screen.getByRole('link', { name: 'Play Memory Flash' })).toHaveAttribute('href', '#/memory-flash')
    expect(screen.queryByText('Coming soon')).toBeNull()
    expect(localStorage.length).toBe(0)
  })

  it('renders Precision Tap immediately when its route is opened', () => {
    window.history.replaceState(null, '', '#/precision-tap')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Ready?' })).toBeVisible()
    expect(screen.queryByText('Loading Precision Tap…')).toBeNull()
  })

  it('renders Reaction Test immediately when its route is opened', () => {
    window.history.replaceState(null, '', '#/reaction-test')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Reaction Test' })).toBeVisible()
    expect(screen.queryByText('Loading Reaction Test…')).toBeNull()
  })

  it('renders Memory Flash immediately when its route is opened', () => {
    window.history.replaceState(null, '', '#/memory-flash')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Memory Flash' })).toBeVisible()
    expect(screen.queryByText('Loading Memory Flash…')).toBeNull()
  })

  it('renders Event Challenge immediately when its route is opened', () => {
    window.history.replaceState(null, '', '#/event-challenge')
    render(<App />)
    expect(screen.getByLabelText(`Version ${APP_VERSION}`)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Event Challenge' })).toBeVisible()
    expect(screen.queryByText('Loading Event Challenge…')).toBeNull()
  })

  it('recovers from invalid settings and saves changes from either control', async () => {
    const user = userEvent.setup()
    localStorage.setItem('c9-reaction-rush:settings:v1', 'null')
    window.history.replaceState(null, '', '#/settings')
    render(<App />)
    expect(screen.getByText(/saved settings could not be read/i)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Mute sound' }))
    expect(screen.queryByText(/saved settings could not be read/i)).toBeNull()
    expect(screen.getByRole('switch', { name: 'Sound effects' })).not.toBeChecked()
    await user.click(screen.getByRole('switch', { name: 'Reduce motion' }))
    expect(readSettings().value).toEqual({ sound: false, reducedMotion: true })
  })

  it('shows the build-derived version and runtime offline details in Settings', () => {
    window.history.replaceState(null, '', '#/settings')
    render(<App />)

    expect(screen.getByLabelText(`Version ${APP_VERSION}`)).toBeVisible()
    expect(screen.getByText('Application version').parentElement).toHaveTextContent(APP_VERSION)
    expect(screen.getByText('Build ID').parentElement).toHaveTextContent(APP_BUILD_ID)
    expect(screen.getByText('Active cache version').parentElement).toHaveTextContent('Unavailable')
    expect(screen.getByText('Waiting update').parentElement).toHaveTextContent('None')
    expect(screen.getByText('Offline readiness').parentElement).toHaveTextContent('Not checked')
  })

  it('shows only the selected mode and orders completed runs by score', async () => {
    const user = userEvent.setup()
    recordScore(new GameSession('memory-flash').finish(14))
    recordScore(new GameSession('memory-flash').finish(19))
    recordScore(new GameSession('precision-tap').finish(98))
    window.history.replaceState(null, '', '#/leaderboard')
    render(<App />)
    expect(screen.getByText('No scores yet')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Memory Flash' }))
    const table = screen.getByRole('table', { name: 'Memory Flash results' })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows.slice(1).map((row) => row.lastChild?.textContent)).toEqual(['19', '14'])
    expect(within(table).queryByText('98')).toBeNull()
  })

  it('distinguishes unreadable history from an empty leaderboard', () => {
    localStorage.setItem('c9-reaction-rush:leaderboard:v1', '{')
    window.history.replaceState(null, '', '#/leaderboard')
    render(<App />)
    expect(screen.getByText(/scores could not be read/i)).toBeVisible()
    expect(screen.queryByText('No scores yet')).toBeNull()
    expect(localStorage.getItem('c9-reaction-rush:leaderboard:v1')).toBe('{')
  })

  it('keeps changes in memory and reports a full device without losing control of sound', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '#/settings')
    // Use the real storage quota of the test browser.
    localStorage.setItem('x', 'x'.repeat(4_999_999))
    render(<App />)
    await user.click(screen.getByRole('switch', { name: 'Sound effects' }))
    expect(screen.getByText(/settings are temporary/i)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Enable sound' })).toBeVisible()
    expect(readSettings().value.sound).toBe(true)
  })

  it('offers recovery when a component fails during rendering', () => {
    function BrokenView(): never {
      throw new Error('Failed to render')
    }
    const onCaughtError = vi.fn()
    render(<ErrorBoundary><BrokenView /></ErrorBoundary>, { onCaughtError })
    expect(onCaughtError).toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/arcade couldn't load/i)
    expect(screen.getByRole('button', { name: 'Reload arcade' })).toBeVisible()
  })

  it('exposes a waiting service-worker update without activating it', async () => {
    const createWorker = (state: ServiceWorkerState) => Object.assign(new EventTarget(), { state, skipWaiting: vi.fn() })
    const active = createWorker('activated')
    const registration = Object.assign(new EventTarget(), {
      active,
      installing: null as ReturnType<typeof createWorker> | null,
      waiting: null as ReturnType<typeof createWorker> | null,
    })
    const serviceWorker = Object.assign(new EventTarget(), {
      register: vi.fn().mockResolvedValue(registration),
      controller: active,
    })
    vi.stubEnv('PROD', true)
    vi.stubGlobal('navigator', { serviceWorker })

    const app = render(<App />)
    try {
      await waitFor(() => expect(app.container.querySelector('.app')).toHaveAttribute('data-offline-registration', 'registered'))
      const installing = createWorker('installing')
      registration.installing = installing
      registration.dispatchEvent(new Event('updatefound'))
      registration.installing = null
      registration.waiting = installing
      installing.state = 'installed'
      installing.dispatchEvent(new Event('statechange'))

      await waitFor(() => expect(app.container.querySelector('.app')).toHaveAttribute('data-offline-update-waiting', 'true'))
      expect(installing.skipWaiting).not.toHaveBeenCalled()
      expect(serviceWorker.controller).toBe(active)
    } finally {
      app.unmount()
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
    }
  })
})
