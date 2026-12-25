import { StrictMode } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLeaderboard } from '../../src/features/leaderboard/leaderboard'
import ReactionTestPage from '../../src/features/modes/reaction-test/ReactionTestPage'

const button = (name: string) => screen.getByRole('button', { name })
const area = () => button('Reaction area')
const start = () => fireEvent.click(button('Start challenge'))
const next = () => fireEvent.click(button('Next round'))
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const press = (pointerType = 'mouse') => fireEvent.pointerDown(area(), {
  button: 0, isPrimary: true, pointerType,
})

function renderGame(name?: string) {
  const feedback = vi.fn()
  const view = render(<StrictMode><ReactionTestPage onFeedback={feedback} /></StrictMode>)
  if (name) fireEvent.change(screen.getByLabelText(/Nickname/), { target: { value: name } })
  return { ...view, feedback }
}

beforeEach(() => {
  vi.useFakeTimers()
  // The midpoint of the 1,500–4,000 ms range gives a 2,750 ms wait.
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Reaction Test interface', () => {
  it('blocks both kinds of input during every countdown step and reacts only to the real signal', () => {
    const { feedback } = renderGame()
    expect(screen.getByText('3s to respond')).toBeVisible()
    start()
    for (const step of ['3', '2', '1', 'GO']) {
      expect(within(area()).getByText(step)).toBeVisible()
      expect(area()).toHaveAttribute('aria-disabled', 'true')
      press()
      fireEvent.keyDown(area(), { key: ' ' })
      advance(step === 'GO' ? 500 : 1000)
    }
    expect(area()).toHaveTextContent('Wait…')
    expect(feedback).toHaveBeenCalledTimes(1)
    fireEvent.click(area(), { detail: 1 }) // release from a countdown press
    fireEvent.keyDown(area(), { key: ' ', repeat: true })
    fireEvent.keyDown(area(), { key: 'Enter', ctrlKey: true })
    fireEvent.keyDown(button('Restart challenge'), { key: 'Enter' })
    fireEvent.pointerDown(area(), { button: 2, isPrimary: true })
    fireEvent.pointerDown(area(), { button: 0, isPrimary: false })
    advance(2749)
    expect(area()).toHaveTextContent('Wait…')
    advance(1)
    expect(area()).toHaveTextContent('GO!')
    expect(screen.getByRole('timer')).toHaveTextContent('3.0 s')
    advance(200)
    expect(screen.getByRole('timer')).toHaveTextContent('2.8 s')
    fireEvent.keyDown(area(), { key: ' ' })
    expect(screen.getByRole('heading', { name: '200 ms' })).toBeVisible()
    expect(screen.getByText('+540 points')).toBeVisible()
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(feedback).toHaveBeenCalledTimes(2)
    expect(button('Next round')).toHaveFocus()
  })

  it('plays five mixed rounds, submits once, then starts a clean retry with a new ID', () => {
    renderGame('Reaction Hero')
    start()
    advance(6450)
    press()
    expect(screen.getByText('Round 1 result')).toBeVisible()
    next()
    advance(3500)
    press('touch')
    expect(screen.getByRole('heading', { name: 'False start' })).toBeVisible()
    expect(screen.getByText('−100 penalty')).toBeVisible()
    next()
    advance(9249)
    expect(area()).toHaveTextContent('GO!')
    advance(1)
    expect(screen.getByRole('heading', { name: 'Missed' })).toBeVisible()
    expect(screen.getByText('0 points')).toBeVisible()
    next()
    advance(6500)
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(readLeaderboard().value).toHaveLength(0)
    next()
    advance(6550)
    press('touch')

    const results = screen.getByRole('region', { name: 'Final results' })
    expect(results).toHaveTextContent('1,436 / 3,000')
    expect(results).toHaveTextContent('GradeD')
    expect(results).toHaveTextContent('Average time250 ms')
    expect(results).toHaveTextContent('Best time200 ms')
    expect(results).toHaveTextContent('Valid reactions3False starts1Missed1')
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(6)
    expect(table).toHaveTextContent('1Valid200 ms+540')
    expect(table).toHaveTextContent('2False start—−100')
    expect(table).toHaveTextContent('3Missed—0')
    expect(table).toHaveTextContent('5Valid300 ms+484')
    fireEvent.keyDown(window, { key: ' ' })
    advance(10000)
    const first = readLeaderboard().value
    expect(first).toMatchObject([{ mode: 'reaction-test', points: 1436, player: 'Reaction Hero' }])
    const firstDetails = first[0]?.details
    expect(firstDetails?.kind).toBe('reaction-test')
    if (firstDetails?.kind === 'reaction-test') {
      expect(firstDetails.rounds).toHaveLength(5)
      expect(firstDetails.rounds.slice(0, 3).map(({ kind }) => kind))
        .toEqual(['valid', 'false-start', 'missed'])
    }

    fireEvent.click(button('Retry challenge'))
    expect(area()).toHaveTextContent('Countdown3')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('list', { name: 'Round history' })).not.toHaveTextContent('ms')
    for (let i = 0; i < 5; i++) {
      if (i > 0) next()
      advance(9250)
    }
    expect(screen.getByText('No valid reactions to average.')).toBeVisible()
    const entries = readLeaderboard().value
    expect(entries).toMatchObject([{ points: 1436 }, { points: 0 }])
    expect(entries.map((entry) => entry.player)).toEqual(['Reaction Hero', 'Reaction Hero'])
    expect(entries[1]?.details).toMatchObject({ kind: 'reaction-test', rounds: Array(5).fill({ kind: 'missed' }) })
    expect(entries[1]?.id).not.toBe(first[0]?.id)
  })

  it.each([800, 3500, 6500])('restarts only the interrupted round after hiding at %i ms', (elapsed) => {
    renderGame()
    start()
    advance(6450)
    press()
    next()
    advance(elapsed)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    advance(12000)
    expect(screen.getByRole('heading', { name: 'Round paused' })).toBeVisible()
    fireEvent.click(button('Restart round'))
    expect(screen.queryByRole('timer')).toBeNull()
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    fireEvent.click(button('Restart round'))
    advance(6450)
    press()
    expect(screen.getByText('Round 2 result')).toBeVisible()
    expect(screen.getAllByText('200 ms')).toHaveLength(3)
    expect(readLeaderboard().value).toHaveLength(0)
  })

  it('cancels a run on restart and unmount without writing partial results', () => {
    const { unmount } = renderGame()
    start()
    advance(3500)
    fireEvent.keyDown(area(), { key: 'Enter' })
    expect(screen.getByRole('heading', { name: 'False start' })).toBeVisible()
    next()
    advance(6500)
    fireEvent.click(button('Restart challenge'))
    advance(12000)
    expect(button('Start challenge')).toBeVisible()
    expect(screen.queryByText('False start')).toBeNull()
    start()
    advance(3500)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    fireEvent.keyDown(window, { key: 'Enter' })
    advance(12000)
    expect(readLeaderboard().value).toHaveLength(0)
    renderGame()
    expect(button('Start challenge')).toBeVisible()
  })

  it('keeps the final results readable when storage cannot accept a new score', () => {
    const key = 'c9-reaction-rush:leaderboard:v1'
    localStorage.setItem(key, '{')
    renderGame()
    start()
    for (let i = 0; i < 5; i++) {
      if (i > 0) next()
      advance(6450)
      fireEvent.click(area(), { detail: 0 }) // assistive activation
    }
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be saved/i)
    expect(screen.getByRole('region', { name: 'Final results' })).toHaveTextContent('2,700 / 3,000')
    expect(localStorage.getItem(key)).toBe('{')
    expect(button('Retry challenge')).toBeVisible()
  })
})
