import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EventChallenge } from '../../src/features/event/challenge'
import { eventLeaderboard } from '../../src/features/leaderboard/eventLeaderboard'
import { readLeaderboard } from '../../src/features/leaderboard/leaderboard'

const advance = (ms: number) => vi.advanceTimersByTime(ms)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function enterReaction(event: EventChallenge, name = 'Ace') {
  event.setup()
  expect(event.prepare(name)).toBe(true)
  event.startGame()
  const state = event.getSnapshot()
  if (state.phase !== 'playing' || state.mode !== 'reaction-test') throw new Error('Expected Reaction Test')
  return state.game
}

function enterMemory(event: EventChallenge) {
  const reaction = enterReaction(event)
  for (let round = 0; round < 5; round++) {
    if (round) reaction.advance()
    advance(6450)
    expect(reaction.respond()).toBe(true)
    expect(reaction.respond()).toBe(false)
  }
  expect(event.getSnapshot()).toMatchObject({ phase: 'intro', mode: 'precision-tap', completed: [{ points: 2700 }] })
  expect(eventLeaderboard.read().value).toHaveLength(0)
  advance(1000)
  event.startGame()
  const precision = event.getSnapshot()
  if (precision.phase !== 'playing' || precision.mode !== 'precision-tap') throw new Error('Expected Precision Tap')
  advance(3000)
  const tap = precision.game.getSnapshot()
  if (tap.phase !== 'playing') throw new Error('Expected active target')
  expect(precision.game.respond(tap.target, { kind: 'target' })).toBe(true)
  expect(precision.game.respond(tap.target, { kind: 'target' })).toBe(false)
  advance(24_000)
  expect(event.getSnapshot()).toMatchObject({
    phase: 'intro', mode: 'memory-flash', completed: [{ points: 2700 }, { points: 41 }],
  })
  expect(eventLeaderboard.read().value).toHaveLength(0)
  advance(2000)
  event.startGame()
  const memory = event.getSnapshot()
  if (memory.phase !== 'playing' || memory.mode !== 'memory-flash') throw new Error('Expected Memory Flash')
  return memory.game
}

describe('Event Challenge lifecycle', () => {
  it('requires player setup and a single launch per game, with a clean reset even during a round', () => {
    const event = new EventChallenge()
    const notify = vi.fn()
    const unsubscribe = event.subscribe(notify)
    event.startGame()
    expect(event.prepare('Ace')).toBe(false)
    expect(event.getSnapshot()).toEqual({ phase: 'welcome' })
    event.setup()
    expect(event.prepare('<<')).toBe(false)
    expect(event.prepare('  Ace   18  ')).toBe(true)
    expect(event.prepare('Other')).toBe(false)
    expect(event.getSnapshot()).toEqual({ phase: 'intro', mode: 'reaction-test', player: 'Ace 18', completed: [] })
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    event.startGame()
    expect(event.getSnapshot().phase).toBe('intro')
    hidden.mockReturnValue(false)
    event.startGame()
    const active = event.getSnapshot()
    event.startGame()
    event.setup()
    expect(event.getSnapshot()).toBe(active)
    expect(vi.getTimerCount()).toBe(1)
    expect(notify).toHaveBeenCalledTimes(3)
    unsubscribe()
    event.reset('cancelled')
    expect(vi.getTimerCount()).toBe(0)
    expect(notify).toHaveBeenCalledTimes(3)
    expect(event.getSnapshot()).toEqual({ phase: 'welcome', reason: 'cancelled' })
    event.setup()
    expect(event.prepare('')).toBe(true)
    expect(event.getSnapshot()).toEqual({ phase: 'intro', player: 'Guest 1', mode: 'reaction-test', completed: [] })
    event.reset()
  })

  it('discards late input and callbacks from an abandoned player before a later attempt', () => {
    const event = new EventChallenge()
    const old = enterReaction(event)
    advance(3500)
    event.reset()
    const current = enterReaction(event, 'New')
    expect(old.respond()).toBe(false)
    expect(current.getSnapshot()).toMatchObject({ phase: 'countdown', rounds: [] })
    advance(6250)
    expect(current.getSnapshot().phase).toBe('go')
    current.interrupt()
    expect(event.getSnapshot()).toEqual({ phase: 'welcome', reason: 'interrupted' })
    advance(250_000)
    expect(eventLeaderboard.read().value).toEqual([])
    expect(readLeaderboard().value).toEqual([])
  })

  it('commits at the last input, retains the feedback cue and cannot replay completion', () => {
    const event = new EventChallenge()
    const memory = enterMemory(event)
    advance(5400)
    const pending = memory.getSnapshot()
    expect(memory.select(pending, 1)).toBe('wrong')
    expect(memory.select(pending, 1)).toBe('ignored')
    expect(event.getSnapshot().phase).toBe('finishing')
    const saved = eventLeaderboard.read().value
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ player: 'Ace', points: 2741 })
    advance(1600)
    expect(event.getSnapshot()).toMatchObject({
      phase: 'results',
      report: {
        elapsedMs: 67_650, saved: true, score: { total: 2741 },
        reaction: { bestMs: 200 }, precision: { hits: 1 }, memory: { cleared: 0 },
      },
    })
    event.startGame()
    memory.interrupt()
    event.setup()
    expect(event.getSnapshot()).toEqual({ phase: 'setup' })
    expect(event.prepare('')).toBe(true)
    expect(event.getSnapshot()).toEqual({ phase: 'intro', mode: 'reaction-test', player: 'Guest 1', completed: [] })
    advance(300_000)
    expect(eventLeaderboard.read().value).toEqual(saved)
    expect(readLeaderboard().value).toEqual([])
  })

  it('keeps a completed score when the page closes during the last cue', () => {
    const event = new EventChallenge()
    const memory = enterMemory(event)
    advance(5400)
    memory.select(memory.getSnapshot(), 9)
    event.reset('interrupted')
    advance(2000)
    expect(vi.getTimerCount()).toBe(0)
    expect(event.getSnapshot().phase).toBe('welcome')
    expect(eventLeaderboard.read().value).toHaveLength(1)
  })

  it('ends at the unmodified Memory Flash deadline without adding a feedback delay', () => {
    const event = new EventChallenge()
    enterMemory(event)
    advance(149_999)
    expect(event.getSnapshot().phase).toBe('playing')
    expect(eventLeaderboard.read().value).toHaveLength(0)
    advance(1)
    expect(event.getSnapshot()).toMatchObject({
      phase: 'results', report: { elapsedMs: 212_250, memory: { ending: { kind: 'timeout' } } },
    })
    expect(eventLeaderboard.read().value).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
