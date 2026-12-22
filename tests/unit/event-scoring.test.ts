import { describe, expect, it } from 'vitest'
import { playerName } from '../../src/features/event/player'
import { EVENT_MAX, eventGrade, scoreEvent } from '../../src/features/event/scoring'
import { eventLeaderboard, isEventEntry, type EventEntry } from '../../src/features/leaderboard/eventLeaderboard'
import { readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import type { ScoreEntry } from '../../src/game/scoring'
import { GameSession } from '../../src/game/session'

function scores(reaction = 2700, precision = 41, memory = 120) {
  return [
    new GameSession('reaction-test').finish(reaction),
    new GameSession('precision-tap').finish(precision),
    new GameSession('memory-flash').finish(memory),
  ] as const
}

function completed(points: number, player: string, completedAt: number): EventEntry {
  return {
    ...new GameSession('event-challenge').finish(points),
    completedAt, player, games: scores(points, 0, 0),
  }
}

describe('event scoring', () => {
  it('weights all three games equally and preserves exact points regardless of entry order', () => {
    const games = scores()
    expect(scoreEvent(games)).toEqual({ total: 2861, grade: 'F', label: 'Warming up' })
    expect(scoreEvent([...games].reverse())).toEqual(scoreEvent(games))
    expect(scoreEvent(scores(0, 0, 0)).total).toBe(0)
    for (const only of [scores(3000, 0, 0), scores(0, 3000, 0), scores(0, 0, 3000)]) {
      expect(scoreEvent(only).total).toBe(3000)
    }
    expect(EVENT_MAX).toBe(9000)
    expect(scoreEvent(scores(3000, 3000, 3000))).toEqual({ total: 9000, grade: 'S', label: 'Elite' })
  })

  it('refuses incomplete arrays, unknown modes, duplicate games and reused attempt IDs', () => {
    const [a, b, c] = scores()
    const sparse = Object.assign(new Array<ScoreEntry | undefined>(3), { 0: a, 2: c })
    for (const bad of [
      null, {}, [], [a, b], [a, b, c, a], sparse, [a, b, undefined], [a, a, c],
      [a, b, { ...c, mode: a.mode }], [a, b, { ...c, id: b.id }],
      [a, b, { ...c, id: ' ' }], [a, b, { ...c, mode: 'event-challenge' }],
      [a, b, { ...c, completedAt: Infinity }], [a, b, { ...c, points: '120' }],
    ]) expect(() => scoreEvent(bad as ScoreEntry[])).toThrow(RangeError)
  })

  it.each([-1, 0.5, 3001, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid points in any game (%s)', (points) => {
      const entries = scores()
      for (const index of [0, 1, 2]) {
        const bad = entries.map((item, i) => i === index ? { ...item, points } : item)
        expect(() => scoreEvent(bad)).toThrow(RangeError)
      }
    },
  )

  it.each([
    [0, 'F'], [3599, 'F'], [3600, 'D'], [5399, 'D'], [5400, 'C'], [6299, 'C'],
    [6300, 'B'], [7199, 'B'], [7200, 'A'], [8099, 'A'], [8100, 'S'], [9000, 'S'],
  ] as const)('assigns %i points the grade %s', (total, grade) => {
    expect(eventGrade(total).grade).toBe(grade)
  })

  it('rejects impossible totals', () => {
    for (const bad of [-1, 9001, 0.1, NaN, Infinity]) expect(() => eventGrade(bad)).toThrow(RangeError)
  })
})

describe('event leaderboard', () => {
  const key = 'c9-reaction-rush:event-leaderboard:v1'
  it('ranks only finished events, keeps solo history byte-for-byte and guards every attempt ID', () => {
    const solo = new GameSession('memory-flash').finish(280)
    expect(recordScore(solo)).toBe(true)
    const soloKey = 'c9-reaction-rush:leaderboard:v1'
    const original = localStorage.getItem(soloKey)
    const low = completed(0, 'Guest', 8)
    const late = completed(2700, 'Late', 11)
    const early = completed(2700, 'Early', 9)
    for (const game of [low, late, early]) expect(eventLeaderboard.record(game)).toBe(true)
    expect(eventLeaderboard.record(early)).toBe(false)
    expect(eventLeaderboard.record({ ...early, id: 'new-id', player: 'Replay' })).toBe(false)
    expect(eventLeaderboard.record({ ...low, games: scores(0, 0, 0) })).toBe(false)
    expect(eventLeaderboard.read()).toEqual({ value: [early, late, low], error: null })
    expect(localStorage.getItem(soloKey)).toBe(original)
    expect(readLeaderboard()).toEqual({ value: [solo], error: null })
  })

  it('checks names, timestamps, identity, components and the sum before accepting a record', () => {
    const good = completed(2700, 'Guest', 0)
    for (const malformed of [
      null, {}, { ...good, mode: 'reaction-test' }, { ...good, id: good.games[0]?.id },
      { ...good, completedAt: -1 }, { ...good, player: '' }, { ...good, player: 123 },
      { ...good, player: 'X'.repeat(17) }, { ...good, points: 2701 }, { ...good, points: 9001 },
      { ...good, games: good.games.slice(1) }, { ...good, games: [good, good, good] },
    ]) {
      expect(isEventEntry(malformed)).toBe(false)
      expect(eventLeaderboard.record(malformed as EventEntry)).toBe(false)
    }
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('preserves unreadable history while still allowing independent play', () => {
    const sample = completed(0, 'Guest', 0)
    for (const raw of ['{', JSON.stringify([sample, sample]), '[{"points":300}]']) {
      localStorage.setItem(key, raw)
      expect(eventLeaderboard.read()).toEqual({ value: [], error: 'invalid' })
      expect(eventLeaderboard.record(sample)).toBe(false)
      expect(localStorage.getItem(key)).toBe(raw)
    }
    expect(recordScore(new GameSession('reaction-test').finish(5))).toBe(true)
  })

  it('supports optional and international names without accepting misleading labels', () => {
    expect(playerName('   ')).toBe('Guest')
    expect(playerName('  Lee    09.-_  ')).toBe('Lee 09.-_')
    expect(playerName('Mari\u0301a')).toBe('María')
    expect(playerName('खिलाड़ी')).toBe('खिलाड़ी')
    for (const value of ['x'.repeat(17), '<tag>', 'x\u202ey', '---', 'a\u0000b']) {
      expect(playerName(value)).toBeNull()
    }
  })
})
