import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EventPage from '../../src/features/event/EventPage'
import { eventLeaderboard } from '../../src/features/leaderboard/eventLeaderboard'
import { readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import { LeaderboardPage } from '../../src/features/leaderboard/LeaderboardPage'
import { GameSession } from '../../src/game/session'

const button = (name: string) => screen.getByRole('button', { name })
const field = () => screen.getByRole('textbox', { name: /Nickname/ })
const click = (name: string) => fireEvent.click(button(name))
const key = (area: HTMLElement, key: string) => fireEvent.keyDown(area, { key })
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const region = (name: string) => screen.getByRole('region', { name })
const input = (value: string) => fireEvent.change(field(), { target: { value } })

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function openEvent() {
  const feedback = vi.fn()
  const view = render(<StrictMode><EventPage onFeedback={feedback} /></StrictMode>)
  expect(within(screen.getByRole('list', { name: 'Game sequence' }))
    .getAllByRole('heading').map((heading) => heading.textContent))
    .toEqual(['Reaction Test', 'Precision Tap', 'Memory Flash'])
  click('Start Challenge')
  return { ...view, feedback }
}

function startReaction(name = '') {
  if (name) input(name)
  click(name ? 'Continue' : 'Continue as Guest')
  expect(screen.getByText('Game 1 of 3')).toBeVisible()
  expect(screen.getByText(name || 'Guest 1')).toBeVisible()
  click('Start Reaction Test')
  expect(screen.queryByRole('link', { name: 'Arcade' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Restart/ })).toBeNull()
}

function playReaction(valid = true) {
  for (let i = 0; i < 5; i++) {
    if (i) click('Next round')
    const area = button('Reaction area')
    if (!valid || i === 0) {
      advance(3500)
      key(area, ' ')
    } else if (i === 1) advance(9250)
    else {
      advance(6450)
      key(area, 'Enter')
    }
  }
  expect(screen.getByText('Game 2 of 3')).toBeVisible()
}

function playPrecision(hits: number) {
  click('Start Precision Tap')
  advance(3000)
  const area = screen.getByRole('group', { name: 'Precision play area' })
  expect(area).toHaveFocus()
  for (let index = 0; index < hits; index++) {
    const target = within(area).getByRole('button', { name: /^Target/ })
    fireEvent.pointerDown(target, { isPrimary: true, button: 0, pointerType: 'touch' })
    advance(1000)
  }
  fireEvent.pointerDown(area, { isPrimary: true, button: 0 })
  advance(24_000 - 1000 * hits)
  expect(screen.getByText('Game 3 of 3')).toBeVisible()
}

describe('combined event interface', () => {
  it('plays all three games in order, commits one accurate event and isolates the next guest', () => {
    const original = new GameSession('precision-tap').finish(41)
    expect(recordScore(original)).toBe(true)
    const { feedback, unmount } = openEvent()
    startReaction('Nova')
    playReaction()
    expect(screen.getByText('Complete · 1,520 pts')).toBeVisible()
    playPrecision(5)
    expect(screen.getByText('Complete · 292 pts')).toBeVisible()
    expect(eventLeaderboard.read().value).toEqual([])
    expect(readLeaderboard().value).toEqual([original])
    click('Start Memory Flash')
    const board = screen.getByRole('group', { name: 'Memory tiles' })
    expect(board).toHaveFocus()
    advance(5400)
    key(board, '5')
    advance(200)
    key(board, '6')
    advance(200)
    key(board, '5')
    expect(screen.getByRole('heading', { name: 'Level clear' })).toBeVisible()
    advance(4800)
    key(board, '1')
    key(board, '1')
    expect(screen.getByRole('heading', { name: 'Wrong tile' })).toBeVisible()
    expect(eventLeaderboard.read().value).toHaveLength(1)
    advance(1600)
    const results = region('Combined results')
    expect(results).toHaveTextContent('3 of 3 complete')
    expect(results).toHaveTextContent('Elapsed time 1:10')
    expect(results).toHaveTextContent('Nova · Combined score')
    expect(results).toHaveTextContent('1,932 / 9,000')
    expect(results).toHaveTextContent('GradeFWarming up')
    expect(region('Reaction Test')).toHaveTextContent('1,520 / 3,000')
    expect(region('Reaction Test')).toHaveTextContent('Valid reactions3 / 5Average time200 msBest time200 msFalse starts / missed1 / 1')
    expect(region('Precision Tap')).toHaveTextContent('292 / 3,000')
    expect(region('Precision Tap')).toHaveTextContent('Hits5Misses25Accuracy17%Best streak5')
    expect(region('Memory Flash')).toHaveTextContent('120 / 3,000')
    expect(region('Memory Flash')).toHaveTextContent('Levels cleared1 / 10Longest clear3 tilesCorrect taps3FinishWrong tile')
    expect(screen.getByRole('link', { name: /Saved to local event/ })).toHaveAttribute('href', '#/leaderboard?mode=event-challenge')
    expect(screen.getByRole('link', { name: 'Return to Arcade' })).toHaveAttribute('href', '#/')
    expect(feedback).toHaveBeenCalled()
    const savedEvent = eventLeaderboard.read().value[0]
    expect(savedEvent).toMatchObject({ player: 'Nova', points: 1932 })
    expect(savedEvent?.details?.kind).toBe('event-challenge')
    expect(savedEvent?.details?.elapsedMs).toBeGreaterThan(0)
    expect(savedEvent?.details?.elapsedMs).toBeLessThan(150_000)
    expect(savedEvent?.games).toHaveLength(3)
    const [savedReaction, savedPrecision, savedMemory] = savedEvent?.games ?? []
    expect(savedReaction?.details?.kind).toBe('reaction-test')
    expect(savedPrecision?.details?.kind).toBe('precision-tap')
    expect(savedMemory?.details).toMatchObject({
      kind: 'memory-flash', cleared: 1, ending: { kind: 'wrong' },
    })

    click('Play Again')
    expect(field()).toHaveValue('')
    expect(screen.queryByText('Nova')).toBeNull()
    expect(screen.queryByText(/Complete ·/)).toBeNull()
    startReaction()
    playReaction(false)
    playPrecision(0)
    click('Start Memory Flash')
    advance(150_000)
    expect(region('Combined results')).toHaveTextContent('Guest 1 · Combined score0 / 9,000')
    expect(region('Reaction Test')).toHaveTextContent('Average time—Best time—')
    expect(region('Memory Flash')).toHaveTextContent('Time’s up')
    const saved = eventLeaderboard.read().value
    expect(saved).toMatchObject([{ player: 'Nova', points: 1932 }, { player: 'Guest 1', points: 0 }])
    expect(saved[0]?.id).not.toBe(saved[1]?.id)
    advance(90_000)
    expect(screen.getByText(/previous session closed/i)).toBeVisible()
    expect(screen.queryByText('Guest 1')).toBeNull()
    unmount()

    render(<LeaderboardPage initialMode="event-challenge" />)
    expect(screen.getByText(/on this device/)).toBeVisible()
    const scores = screen.getByRole('table', { name: 'Event Challenge results' })
    expect(within(scores).getAllByRole('row')).toHaveLength(3)
    expect(scores).toHaveTextContent('Nova')
    expect(scores).toHaveTextContent('Guest 1')
    click('Precision Tap')
    expect(screen.queryByText('Nova')).toBeNull()
    expect(screen.getByRole('table', { name: 'Precision Tap results' })).toHaveTextContent('41')
    expect(readLeaderboard().value).toEqual([original])
  }, 15_000)

  it('blocks invalid names and forgets drafts on back, inactivity or browser interruption', () => {
    openEvent()
    input('<script>')
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(button('Continue')).toBeDisabled()
    input('Player')
    click('Back')
    click('Start Challenge')
    expect(field()).toHaveValue('')
    input('Old player')
    advance(60_000)
    expect(screen.getByText(/Returning to welcome/)).toBeVisible()
    fireEvent.keyDown(field(), { key: 'Tab' })
    advance(59_999)
    expect(field()).toHaveValue('Old player')
    advance(30_001)
    click('Start Challenge')
    expect(field()).toHaveValue('')
    input('Other')
    fireEvent(window, new Event('pagehide'))
    expect(screen.getByText(/previous session has been cleared/)).toBeVisible()
    click('Start Challenge')
    expect(field()).toHaveValue('')
    expect(localStorage.length).toBe(0)
  })

  it('allows dismissing exit, then cancels safely without saving a partial score', () => {
    // jsdom lacks showModal/close. Native focus, Escape and the backdrop are tested in Chromium.
    const proto = HTMLDialogElement.prototype
    Object.defineProperties(proto, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
    })
    try {
      openEvent()
      startReaction('Leaving')
      click('Exit event')
      click('Keep playing')
      expect(button('Reaction area')).toBeVisible()
      playReaction()
      click('Exit event')
      expect(screen.getByRole('dialog')).toHaveTextContent(/clears your name and progress/)
      click('End run')
      expect(screen.getByText(/Run cancelled/)).toBeVisible()
      click('Start Challenge')
      expect(field()).toHaveValue('')
      expect(screen.queryByText('Leaving')).toBeNull()
      startReaction()
      expect(screen.getByRole('list', { name: 'Round history' })).not.toHaveTextContent(/ms/)
      expect(eventLeaderboard.read().value).toEqual([])
      expect(readLeaderboard().value).toEqual([])
    } finally {
      Reflect.deleteProperty(proto, 'showModal')
      Reflect.deleteProperty(proto, 'close')
    }
  })

  it('cancels on a hidden tab or unmount with no orphan timers or saved progress', () => {
    const { unmount } = openEvent()
    startReaction('Finch')
    playReaction(false)
    click('Start Precision Tap')
    advance(3200)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    advance(100_000)
    expect(screen.queryByText('Finch')).toBeNull()
    expect(screen.getByText(/previous session has been cleared/)).toBeVisible()
    click('Start Challenge')
    startReaction()
    advance(6500)
    unmount()
    advance(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(eventLeaderboard.read().value).toEqual([])
    expect(readLeaderboard().value).toEqual([])
  })

  it('still shows genuine results when event history is unreadable and never overwrites it', () => {
    const key = 'c9-reaction-rush:event-leaderboard:v1'
    localStorage.setItem(key, '{')
    openEvent()
    startReaction()
    playReaction()
    playPrecision(0)
    click('Start Memory Flash')
    advance(150_000)
    expect(region('Combined results')).toHaveTextContent('1,520 / 9,000')
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/)
    expect(localStorage.getItem(key)).toBe('{')
    expect(readLeaderboard().value).toEqual([])
  })
})
