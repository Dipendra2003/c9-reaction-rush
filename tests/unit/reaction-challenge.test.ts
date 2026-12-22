import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReactionChallenge } from '../../src/features/modes/reaction-test/challenge'
import { readLeaderboard } from '../../src/features/leaderboard/leaderboard'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Reaction Test transitions', () => {
  it('locks out countdown input, permits one response, and owns only one timer', () => {
    const game = new ReactionChallenge()
    expect(game.getSnapshot().phase).toBe('ready')
    expect(game.respond()).toBe(false)
    game.advance()
    for (const count of [3, 2, 1, 'GO']) {
      game.advance()
      expect(vi.getTimerCount()).toBe(1)
      expect(game.getSnapshot()).toMatchObject({ phase: 'countdown', count })
      expect(game.respond()).toBe(false)
      vi.advanceTimersByTime(count === 'GO' ? 500 : 1000)
    }
    expect(game.getSnapshot()).toEqual({ phase: 'waiting', rounds: [] })
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(2750)
    expect(game.getSnapshot()).toMatchObject({ phase: 'go', remainingMs: 3000 })
    expect(game.respond()).toBe(false) // no measurable time has elapsed
    vi.advanceTimersByTime(211)
    expect(vi.getTimerCount()).toBe(1)
    expect(game.respond()).toBe(true)
    expect(game.respond()).toBe(false)
    expect(game.getSnapshot()).toMatchObject({ phase: 'result', rounds: [{ kind: 'valid', timeMs: 211 }] })
    expect(vi.getTimerCount()).toBe(0)
    game.advance()
    expect(game.getSnapshot()).toMatchObject({ phase: 'countdown', count: 3 })
    game.reset()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([[0, 1500], [0.5, 2750], [0.9999999, 4000]])(
    'samples a hidden wait of %s random fraction lasting %i ms', (sample, delay) => {
      vi.mocked(Math.random).mockReturnValue(sample)
      const game = new ReactionChallenge()
      game.advance()
      vi.advanceTimersByTime(3500 + delay - 1)
      expect(game.getSnapshot().phase).toBe('waiting')
      vi.advanceTimersByTime(1)
      expect(game.getSnapshot().phase).toBe('go')
      game.reset()
    },
  )

  it('removes the pending signal on a false start and accepts no duplicate input', () => {
    const game = new ReactionChallenge()
    game.advance()
    vi.advanceTimersByTime(3500)
    expect(game.respond()).toBe(true)
    expect(game.respond()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(6000)
    expect(game.getSnapshot()).toMatchObject({ phase: 'result', rounds: [{ kind: 'false-start' }] })
  })

  it('checks the monotonic deadline even before an overdue timeout callback runs', () => {
    const game = new ReactionChallenge()
    game.advance()
    vi.advanceTimersByTime(6250)
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 3000)
    game.respond()
    expect(game.getSnapshot()).toMatchObject({ phase: 'result', rounds: [{ kind: 'missed' }] })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('rejects a queued callback from a cancelled attempt even at the same phase', () => {
    const game = new ReactionChallenge()
    const scheduled = vi.spyOn(window, 'setTimeout')
    game.advance()
    vi.advanceTimersByTime(3500)
    const previousSignal = scheduled.mock.calls.at(-1)?.[0] as () => void
    game.reset()
    game.advance()
    vi.advanceTimersByTime(3500)
    previousSignal()
    expect(game.getSnapshot()).toEqual({ phase: 'waiting', rounds: [] })
    expect(vi.getTimerCount()).toBe(1)
    game.reset()
    expect(readLeaderboard().value).toEqual([])
  })

  it('commits exactly once after the fifth round, including a final timeout', () => {
    const game = new ReactionChallenge()
    for (let i = 0; i < 4; i++) {
      game.advance()
      vi.advanceTimersByTime(6450)
      game.respond()
      expect(readLeaderboard().value).toHaveLength(0)
    }
    game.advance()
    vi.advanceTimersByTime(9250)
    expect(game.getSnapshot()).toMatchObject({ phase: 'finished', saved: true })
    expect(game.getSnapshot().rounds.at(-1)).toEqual({ kind: 'missed' })
    expect(vi.getTimerCount()).toBe(0)
    game.advance()
    game.respond()
    game.interrupt()
    expect(readLeaderboard().value).toMatchObject([{ mode: 'reaction-test', points: 2160 }])
    game.reset()
    expect(game.getSnapshot()).toEqual({ phase: 'ready', rounds: [] })
  })
})
