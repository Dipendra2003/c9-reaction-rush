import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import { MemoryChallenge } from '../../src/features/modes/memory-flash/challenge'
import { GameSession } from '../../src/game/session'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const advance = (ms: number) => vi.advanceTimersByTime(ms)
const press = (game: MemoryChallenge, tile: number) => game.select(game.getSnapshot(), tile)

function beginRecall() {
  const game = new MemoryChallenge(() => 0)
  game.start()
  advance(5400)
  return game
}

describe('Memory Flash controller', () => {
  it('runs a single timer, locks playback and leaves a blank gap after each flash', () => {
    const game = new MemoryChallenge(() => 0)
    expect(game.getSnapshot().phase).toBe('ready')
    expect(press(game, 1)).toBe('ignored')
    game.start()
    for (const count of [3, 2, 1]) {
      game.start()
      expect(vi.getTimerCount()).toBe(1)
      expect(game.getSnapshot()).toMatchObject({ phase: 'countdown', count })
      expect(press(game, 1)).toBe('ignored')
      advance(1000)
    }
    for (const active of [1, 2, 1]) {
      expect(game.getSnapshot()).toMatchObject({ phase: 'show-sequence', active })
      expect(press(game, 2)).toBe('ignored')
      advance(549)
      expect(game.getSnapshot()).toMatchObject({ active })
      advance(1)
      expect(game.getSnapshot()).toMatchObject({ active: null })
      expect(press(game, 2)).toBe('ignored')
      advance(250)
    }
    const state = game.getSnapshot()
    expect(state).toMatchObject({ phase: 'input-sequence', matched: 0, feedback: null })
    expect(state).not.toHaveProperty('pattern')
    expect(state).not.toHaveProperty('active')
    game.reset()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rejects invalid tiles, rapid input and stale presses, then adds one tile to the same prefix', () => {
    const game = beginRecall()
    const first = game.getSnapshot()
    for (const tile of [0, 10, -1, 2.5, NaN, Infinity]) expect(press(game, tile)).toBe('ignored')
    expect(press(game, 1)).toBe('correct')
    expect(game.select(first, 1)).toBe('ignored')
    expect(press(game, 1)).toBe('ignored')
    advance(159)
    expect(press(game, 2)).toBe('ignored')
    expect(game.getSnapshot()).toMatchObject({ matched: 1, feedback: 1 })
    advance(1)
    expect(game.select(first, 2)).toBe('ignored')
    expect(press(game, 2)).toBe('correct')
    advance(160)
    expect(press(game, 1)).toBe('correct')
    expect(game.getSnapshot()).toMatchObject({ phase: 'round-result', level: 1 })
    expect(press(game, 1)).toBe('ignored')
    expect(readLeaderboard().value).toEqual([])
    advance(1600)
    for (const active of [1, 2, 1, 2]) {
      expect(game.getSnapshot()).toMatchObject({ phase: 'show-sequence', level: 2, active })
      advance(800)
    }
    expect(game.getSnapshot()).toMatchObject({ phase: 'input-sequence', matched: 0 })
    game.reset()
  })

  it('ends on the first error and stores one score beside unchanged existing modes', () => {
    const reaction = new GameSession('reaction-test').finish(2010)
    const precision = new GameSession('precision-tap').finish(1900)
    recordScore(reaction)
    recordScore(precision)
    const game = beginRecall()
    for (const tile of [1, 2, 1]) {
      press(game, tile)
      advance(160)
    }
    advance(4640)
    press(game, 1)
    advance(160)
    expect(press(game, 9)).toBe('wrong')
    expect(game.getSnapshot()).toMatchObject({
      phase: 'game-over',
      result: { saved: true, cleared: 1, ending: { kind: 'wrong', matched: 1, selected: 9, expected: 2 } },
    })
    expect(press(game, 2)).toBe('ignored')
    game.start()
    expect(game.getSnapshot().phase).toBe('game-over')
    advance(1600)
    expect(game.getSnapshot().phase).toBe('results')
    game.interrupt()
    advance(200_000)
    expect(readLeaderboard().value).toMatchObject([reaction, precision, { mode: 'memory-flash', points: 120 }])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('finishes level ten with all 75 correct selections, one submission and no eleventh level', () => {
    const game = new MemoryChallenge(() => 0.99)
    game.start()
    advance(3000)
    for (let level = 1; level <= 10; level++) {
      const length = 2 + level
      advance(length * 800)
      for (let i = 0; i < length; i++) {
        expect(game.getSnapshot()).toMatchObject({ phase: 'input-sequence', level, matched: i })
        expect(press(game, i % 2 === 0 ? 9 : 8)).toBe('correct')
        if (i + 1 < length) advance(160)
      }
      if (level < 10) {
        expect(game.getSnapshot().phase).toBe('round-result')
        expect(readLeaderboard().value).toHaveLength(0)
      } else {
        expect(game.getSnapshot()).toMatchObject({ phase: 'game-over', result: { ending: { kind: 'complete' } } })
      }
      advance(1600)
    }
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', result: { cleared: 10, saved: true } })
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toMatchObject([{ mode: 'memory-flash', points: 3000 }])
  })

  it('includes countdown and playback in the hard deadline and retains completed levels', () => {
    const game = beginRecall()
    press(game, 1)
    advance(160)
    press(game, 2)
    advance(160)
    press(game, 1)
    advance(4800)
    press(game, 1)
    advance(150_000 - 10_520 - 1)
    expect(game.getSnapshot()).toMatchObject({ phase: 'input-sequence', seconds: 1 })
    expect(readLeaderboard().value).toEqual([])
    advance(1)
    expect(game.getSnapshot()).toMatchObject({
      phase: 'results', result: { cleared: 1, elapsedMs: 150_000, ending: { kind: 'timeout', matched: 1 } },
    })
    expect(readLeaderboard().value).toMatchObject([{ mode: 'memory-flash', points: 120 }])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('checks the deadline synchronously when the callback is delayed', () => {
    const game = beginRecall()
    vi.spyOn(performance, 'now').mockReturnValue(150_000)
    expect(press(game, 1)).toBe('ignored')
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', result: { ending: { kind: 'timeout' } } })
    expect(readLeaderboard().value).toMatchObject([{ points: 0 }])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('credits a level cleared just before the deadline even during its result screen', () => {
    const game = beginRecall()
    press(game, 1)
    advance(160)
    press(game, 2)
    advance(150_000 - 5560 - 1)
    expect(press(game, 1)).toBe('correct')
    expect(game.getSnapshot().phase).toBe('round-result')
    advance(1)
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', result: { cleared: 1, ending: { kind: 'timeout' } } })
    expect(readLeaderboard().value).toMatchObject([{ points: 120 }])
  })

  it('cancels queued callbacks, stale input and notifications across retries and disposal', () => {
    const scheduled = vi.spyOn(window, 'setTimeout')
    const game = beginRecall()
    const old = game.getSnapshot()
    const stale = scheduled.mock.calls.at(-1)?.[0]
    if (typeof stale !== 'function') throw new Error('Expected scheduled callback')
    const listener = vi.fn()
    const unsubscribe = game.subscribe(listener)
    game.retry()
    expect(listener).toHaveBeenCalled()
    advance(5400)
    const current = game.getSnapshot()
    stale()
    expect(game.select(old, 1)).toBe('ignored')
    expect(game.getSnapshot()).toBe(current)
    expect(vi.getTimerCount()).toBe(1)
    unsubscribe()
    listener.mockClear()
    game.reset()
    expect(listener).not.toHaveBeenCalled()
    expect(game.getSnapshot()).toEqual({ phase: 'ready' })
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toEqual([])
  })

  it.each(['clock', 'input'])('cancels safely when the document becomes hidden before %s', (source) => {
    const game = beginRecall()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    if (source === 'input') expect(press(game, 1)).toBe('ignored')
    else advance(1000)
    game.start()
    game.retry()
    expect(game.getSnapshot().phase).toBe('interrupted')
    expect(readLeaderboard().value).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('preserves the completed score if the tab is hidden during game over', () => {
    const game = beginRecall()
    press(game, 9)
    game.interrupt()
    expect(game.getSnapshot()).toMatchObject({ phase: 'results', result: { saved: true } })
    expect(vi.getTimerCount()).toBe(0)
    expect(readLeaderboard().value).toMatchObject([{ points: 0 }])
  })
})
