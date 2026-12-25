import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLeaderboard } from '../../src/features/leaderboard/leaderboard'
import PrecisionTapPage from '../../src/features/modes/precision-tap/PrecisionTapPage'
import { scorePrecision } from '../../src/features/modes/precision-tap/scoring'

const button = (name: string) => screen.getByRole('button', { name })
const area = () => screen.getByRole('group', { name: 'Precision play area' })
const target = () => within(area()).getByRole('button', { name: /^Target / })
const stats = () => screen.getByLabelText('Live statistics')
const results = () => screen.getByRole('region', { name: 'Final results' })
const values = (section: HTMLElement) => within(section).getAllByRole('definition').map((item) => item.textContent)
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const contact = (element: HTMLElement, pointerType = 'mouse') =>
  fireEvent.pointerDown(element, { button: 0, isPrimary: true, pointerType })

function openGame(name?: string) {
  const feedback = vi.fn()
  const view = render(<StrictMode><PrecisionTapPage onFeedback={feedback} /></StrictMode>)
  if (name) fireEvent.change(screen.getByLabelText(/Nickname/), { target: { value: name } })
  fireEvent.click(button('Start challenge'))
  return { ...view, feedback }
}

beforeEach(() => {
  vi.useFakeTimers()
  // Constant samples alternate between cells 5 and 6.
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Precision Tap interface', () => {
  it('counts down without accepting input, spawns a target and ignores secondary or repeated contact', () => {
    const { feedback } = openGame()
    expect(area()).toHaveFocus()
    for (const step of [3, 2, 1]) {
      expect(area()).toHaveTextContent('Get ready' + step)
      expect(within(area()).queryByRole('button')).toBeNull()
      contact(area())
      fireEvent.keyDown(area(), { key: '5' })
      advance(1000)
    }
    expect(screen.getByRole('timer')).toHaveTextContent('24.0 s')
    expect(target()).toHaveAccessibleName('Target 5')
    expect(values(stats())).toEqual(['0', '0', '—', '0'])
    fireEvent.pointerDown(target(), { button: 2, isPrimary: true })
    fireEvent.pointerDown(area(), { button: 0, isPrimary: false })
    fireEvent.keyDown(area(), { key: '5', repeat: true })
    fireEvent.keyDown(area(), { key: '5', ctrlKey: true })
    fireEvent.keyDown(area(), { key: 'q' })
    fireEvent.keyDown(button('Retry'), { key: '5' })
    fireEvent.click(target(), { detail: 1 })
    expect(values(stats())).toEqual(['0', '0', '—', '0'])
    expect(feedback).toHaveBeenCalledTimes(1)

    contact(target(), 'touch')
    fireEvent.click(area(), { detail: 1 })
    contact(area(), 'touch')
    fireEvent.keyDown(area(), { key: '5' })
    expect(within(area()).queryByRole('button')).toBeNull()
    expect(screen.getByText('80', { exact: false, selector: 'dd' })).toHaveTextContent('80 / 3,000')
    expect(values(stats())).toEqual(['1', '0', '100%', '1'])
    expect(feedback).toHaveBeenCalledTimes(2)
    advance(1000)
    expect(target()).toHaveAccessibleName('Target 6')
    contact(area())
    expect(values(stats())).toEqual(['1', '1', '50%', '0'])
    expect(screen.getByText('60', { exact: false, selector: 'dd' })).toHaveTextContent('60 / 3,000')
    expect(feedback).toHaveBeenCalledTimes(2)
  })

  it('plays a mixed run, advances stages, times out, saves once and starts a clean second session', () => {
    openGame('Tapper')
    advance(3000)
    contact(target())
    advance(1000)
    fireEvent.keyDown(area(), { key: '6' })
    expect(values(stats())).toEqual(['2', '0', '100%', '2'])
    advance(1000)
    fireEvent.keyDown(area(), { key: '4' }) // wrong digit
    advance(1000)
    contact(area()) // outside
    advance(2000) // one expiry
    expect(screen.getByText('Expired')).toBeVisible()
    expect(values(stats())).toEqual(['2', '3', '40%', '0'])
    contact(target(), 'touch')
    advance(2999)
    expect(screen.getByText('Stage 1 / 3')).toBeVisible()
    advance(1)
    expect(screen.getByText('Stage 2 / 3')).toBeVisible()
    expect(screen.getByRole('timer')).toHaveTextContent('16.0 s')
    advance(8000)
    expect(screen.getByText('Stage 3 / 3')).toBeVisible()
    expect(screen.getByRole('timer')).toHaveTextContent('8.0 s')
    advance(7999)
    expect(target()).toBeVisible()
    expect(readLeaderboard().value).toEqual([])
    advance(1)
    expect(screen.queryByRole('timer')).toBeNull()
    expect(results()).toHaveTextContent('132 / 3,000')
    expect(results()).toHaveTextContent('GradeF')
    expect(values(results())).toEqual(['3', '27', '10%', '2'])
    const breakdown = screen.getByRole('region', { name: 'Stage breakdown' })
    expect(breakdown).toHaveTextContent('Stage 1 3 / 8 hits')
    expect(breakdown).toHaveTextContent('Off target 2Expired 25')
    expect(button('Play again')).toHaveFocus()
    expect(screen.getByRole('link', { name: 'Return to arcade' })).toHaveAttribute('href', '#/')
    advance(30_000)
    const first = readLeaderboard().value
    expect(first).toMatchObject([{ mode: 'precision-tap', points: 132, player: 'Tapper', details: { kind: 'precision-tap' } }])
    const firstDetails = first[0]?.details
    expect(firstDetails?.kind).toBe('precision-tap')
    if (firstDetails?.kind === 'precision-tap') {
      expect(firstDetails.outcomes).toHaveLength(30)
      expect(scorePrecision(firstDetails.outcomes).total).toBe(132)
    }
    fireEvent.click(button('Play again'))
    expect(area()).toHaveFocus()
    expect(values(stats())).toEqual(['0', '0', '—', '0'])
    expect(screen.getByRole('timer')).toHaveTextContent('24.0 s')
    advance(27_000)
    expect(values(results())).toEqual(['0', '30', '0%', '0'])
    const entries = readLeaderboard().value
    expect(entries).toMatchObject([{ points: 132 }, { points: 0 }])
    expect(entries.map((entry) => entry.player)).toEqual(['Tapper', 'Tapper'])
    expect(entries[1]?.details).toMatchObject({ kind: 'precision-tap', outcomes: Array(30).fill('expired') })
    expect(entries[0]?.id).not.toEqual(entries[1]?.id)
  })

  it('supports focused target activation and returns keyboard input to the field', () => {
    openGame()
    advance(3000)
    target().focus()
    fireEvent.keyDown(target(), { key: ' ' })
    expect(area()).toHaveFocus()
    advance(1000)
    fireEvent.click(target(), { detail: 0 })
    expect(area()).toHaveFocus()
    advance(1000)
    fireEvent.keyDown(area(), { key: '5' })
    expect(values(stats())).toEqual(['3', '0', '100%', '3'])
  })

  it('retries mid-game with fresh focus and discards partial attempts on unmount', () => {
    const { unmount } = openGame()
    advance(3400)
    contact(target())
    button('Retry').focus()
    fireEvent.click(button('Retry'))
    expect(area()).toHaveFocus()
    expect(area()).toHaveTextContent('Get ready3')
    expect(values(stats())).toEqual(['0', '0', '—', '0'])
    advance(3000)
    expect(target()).toHaveAccessibleName('Target 5')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    fireEvent(window, new Event('pagehide'))
    advance(30_000)
    expect(readLeaderboard().value).toEqual([])
  })

  it.each([750, 5400])('discards progress on a tab interruption at %i ms and requires an explicit retry', (elapsed) => {
    openGame()
    advance(elapsed)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByRole('heading', { name: 'Run interrupted' })).toBeVisible()
    expect(button('Retry')).toHaveFocus()
    fireEvent.click(button('Retry'))
    advance(30_000)
    expect(readLeaderboard().value).toEqual([])
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.queryByRole('group', { name: 'Precision play area' })).toBeNull()
    fireEvent.click(button('Retry'))
    expect(values(stats())).toEqual(['0', '0', '—', '0'])
    advance(3000)
    contact(target())
    fireEvent(window, new Event('pagehide'))
    expect(screen.getByRole('heading', { name: 'Run interrupted' })).toBeVisible()
    advance(0) // Flush jsdom's selection change after focus moves to Retry.
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toEqual([])
  })

  it('keeps results and corrupted history intact if the leaderboard cannot save', () => {
    const storageKey = 'c9-reaction-rush:leaderboard:v1'
    localStorage.setItem(storageKey, '{')
    openGame()
    advance(3000)
    contact(target())
    advance(24_000)
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/i)
    expect(results()).toHaveTextContent('41 / 3,000')
    expect(localStorage.getItem(storageKey)).toBe('{')
    expect(button('Play again')).toBeVisible()
  })
})
