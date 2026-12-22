import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import { PrecisionChallenge } from '../../src/features/modes/precision-tap/challenge'
import { slotAt } from '../../src/features/modes/precision-tap/rules'
import { GameSession } from '../../src/game/session'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function playing(game: PrecisionChallenge) {
  const state = game.getSnapshot()
  if (state.phase !== 'playing') throw new Error('Expected live challenge')
  return state
}

function start() {
  const game = new PrecisionChallenge()
  game.start()
  vi.advanceTimersByTime(3000)
  return game
}

describe('Precision Tap challenge', () => {
  it('locks the three-second countdown, starts one clock and resolves each target once', () => {
    const game = new PrecisionChallenge()
    expect(game.getSnapshot()).toEqual({ phase: 'ready' })
    game.start()
    for (const count of [3, 2, 1]) {
      game.start()
      expect(game.getSnapshot()).toMatchObject({ phase: 'countdown', count })
      expect(vi.getTimerCount()).toBe(1)
      vi.advanceTimersByTime(1000)
    }
    const first = playing(game).target
    expect(first).toMatchObject({ index: 0, digit: 5 })
    expect(playing(game).remainingMs).toBe(24_000)
    game.start()
    vi.advanceTimersByTime(275)
    expect(game.respond(first, { kind: 'key', digit: '0' })).toBe(false)
    expect(game.respond(first, { kind: 'target' })).toBe(true)
    expect(game.respond(first, { kind: 'target' })).toBe(false)
    expect(game.respond(first, { kind: 'outside' })).toBe(false)
    expect(playing(game).outcomes).toEqual(['hit'])
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(725)
    const second = playing(game).target
    expect(second).toMatchObject({ index: 1, digit: 6 })
    expect(game.respond(first, { kind: 'target' })).toBe(false)
    expect(game.respond(second, { kind: 'key', digit: '5' })).toBe(false)
    expect(game.respond(second, { kind: 'key', digit: '6' })).toBe(false)
    expect(playing(game).outcomes).toEqual(['hit', 'miss'])
    game.reset()
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toEqual([])
  })

  it('checks the exact deadline before a pending callback can run and accounts for skipped targets', () => {
    const game = start()
    const { startedAt, target } = playing(game)
    const now = vi.spyOn(performance, 'now').mockReturnValue(startedAt + 1000)
    expect(game.respond(target, { kind: 'target' })).toBe(false)
    expect(playing(game).outcomes).toEqual(['expired'])
    now.mockReturnValue(startedAt + 8200)
    expect(game.respond(playing(game).target, { kind: 'target' })).toBe(false)
    expect(playing(game)).toMatchObject({
      remainingMs: 15_800, target: { index: 8 }, outcomes: Array<string>(8).fill('expired'),
    })
    expect(game.respond(playing(game).target, { kind: 'key', digit: '5' })).toBe(true)
    now.mockReturnValue(startedAt + 25000)
    vi.advanceTimersByTime(100)
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', saved: true })
    expect(readLeaderboard().value).toMatchObject([{ mode: 'precision-tap', points: 41 }])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('closes the last window at exactly 24 seconds, even before the timer fires', () => {
    const game = start()
    vi.advanceTimersByTime(23_999)
    const last = playing(game)
    expect(last.target.index).toBe(29)
    vi.spyOn(performance, 'now').mockReturnValue(last.startedAt + 24_000)
    expect(game.respond(last.target, { kind: 'target' })).toBe(false)
    expect(game.getSnapshot()).toMatchObject({
      phase: 'results', outcomes: Array<string>(30).fill('expired'), saved: true,
    })
    expect(game.respond(last.target, { kind: 'target' })).toBe(false)
    expect(readLeaderboard().value).toMatchObject([{ mode: 'precision-tap', points: 0 }])
  })

  it('allows all 30 hits, waits for the deadline and saves once alongside existing Reaction Test history', () => {
    const previous = new GameSession('reaction-test').finish(2350)
    recordScore(previous)
    const game = start()
    let elapsed = 0
    for (let index = 0; index < 30; index++) {
      const windowEnd = slotAt(index).endMs
      vi.advanceTimersByTime(windowEnd - elapsed - 1)
      const { target } = playing(game)
      expect(target.index).toBe(index)
      expect(game.respond(target, { kind: 'target' })).toBe(true)
      expect(readLeaderboard().value).toEqual([previous])
      vi.advanceTimersByTime(1)
      elapsed = windowEnd
    }
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', saved: true })
    expect(vi.getTimerCount()).toBe(0)
    game.interrupt()
    vi.advanceTimersByTime(50_000)
    const [entry, unchanged] = readLeaderboard().value
    expect(unchanged).toEqual(previous)
    expect(entry).toMatchObject({ mode: 'precision-tap', points: 3000 })
    game.start()
    vi.advanceTimersByTime(27_000)
    const scores = readLeaderboard().value
    expect(scores).toHaveLength(3)
    expect(scores[2]?.id).not.toBe(entry?.id)
    expect(scores[2]?.points).toBe(0)
  })

  it('rejects old inputs and queued callbacks after a retry and unsubscribes cleanly', () => {
    const game = new PrecisionChallenge()
    const notify = vi.fn()
    const unsubscribe = game.subscribe(notify)
    const scheduled = vi.spyOn(window, 'setTimeout')
    game.start()
    vi.advanceTimersByTime(3000)
    const { target } = playing(game)
    const oldCallback = scheduled.mock.calls.at(-1)?.[0]
    if (typeof oldCallback !== 'function') throw new Error('Expected a scheduled callback')
    game.retry()
    vi.advanceTimersByTime(3000)
    const restarted = playing(game)
    expect(restarted.target).toEqual(target)
    expect(game.respond(target, { kind: 'target' })).toBe(false)
    oldCallback()
    expect(game.getSnapshot()).toBe(restarted)
    expect(vi.getTimerCount()).toBe(1)
    expect(notify).toHaveBeenCalled()
    unsubscribe()
    notify.mockClear()
    game.reset()
    expect(notify).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toEqual([])
  })

  it.each(['timer', 'contact'])('cancels safely when hidden before the %s event', (source) => {
    const game = start()
    const { target } = playing(game)
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    if (source === 'timer') vi.advanceTimersByTime(100)
    else game.respond(target, { kind: 'outside' })
    game.start()
    expect(game.getSnapshot()).toEqual({ phase: 'interrupted' })
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toEqual([])
  })
})
