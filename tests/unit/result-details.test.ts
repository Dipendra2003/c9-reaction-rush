import { describe, expect, it } from 'vitest'
import { scoreEvent } from '../../src/features/event/scoring'
import { eventLeaderboard, isEventEntry, type EventEntry } from '../../src/features/leaderboard/eventLeaderboard'
import { isHistoricalScoreEntry } from '../../src/features/leaderboard/resultDetails'
import { scoreMemory } from '../../src/features/modes/memory-flash/scoring'
import { scorePrecision } from '../../src/features/modes/precision-tap/scoring'
import { summarize, type ReactionRound } from '../../src/features/modes/reaction-test/scoring'
import { GameSession } from '../../src/game/session'

const rounds: ReactionRound[] = Array.from({ length: 5 }, () => ({ kind: 'valid', timeMs: 100 }))
const outcomes = Array.from({ length: 30 }, () => 'hit' as const)
const reaction = {
  ...new GameSession('reaction-test').finish(summarize(rounds).total),
  details: { kind: 'reaction-test' as const, rounds },
}
const precision = {
  ...new GameSession('precision-tap').finish(scorePrecision(outcomes).total),
  details: { kind: 'precision-tap' as const, outcomes },
}
const memory = {
  ...new GameSession('memory-flash').finish(scoreMemory(0).total),
  details: {
    kind: 'memory-flash' as const,
    cleared: 0,
    ending: { kind: 'wrong' as const, expected: 1 as const, selected: 2 as const, matched: 0 },
    elapsedMs: 5000,
  },
}

describe('saved result detail validation', () => {
  it('accepts score-consistent snapshots for each individual game', () => {
    for (const entry of [reaction, precision, memory]) expect(isHistoricalScoreEntry(entry)).toBe(true)
  })

  it('accepts legacy score rows without snapshots', () => {
    expect(isHistoricalScoreEntry(new GameSession('reaction-test').finish(0))).toBe(true)
  })

  it('rejects malformed, incomplete, and score-inconsistent snapshots', () => {
    expect(isHistoricalScoreEntry({ ...reaction, points: reaction.points - 1 })).toBe(false)
    expect(isHistoricalScoreEntry({ ...precision, details: { ...precision.details, outcomes: ['hit'] } })).toBe(false)
    expect(isHistoricalScoreEntry({
      ...memory,
      details: { ...memory.details, ending: { ...memory.details.ending, matched: -1 } },
    })).toBe(false)
    expect(isHistoricalScoreEntry({ ...memory, details: { ...memory.details, elapsedMs: Infinity } })).toBe(false)
  })

  it('validates complete Event Challenge snapshots while retaining legacy events', () => {
    const games = [reaction, precision, memory]
    const score = scoreEvent(games)
    const event: EventEntry = {
      ...new GameSession('event-challenge').finish(score.total),
      player: 'Guest',
      games,
      details: { kind: 'event-challenge', elapsedMs: 60_000 },
    }
    expect(isEventEntry(event)).toBe(true)
    expect(isEventEntry({ ...event, games: [reaction, precision, new GameSession('memory-flash').finish(0)] })).toBe(false)
    expect(isEventEntry({ ...event, details: undefined })).toBe(false)
    expect(eventLeaderboard.read().value).toEqual([])

    const legacy: EventEntry = {
      ...new GameSession('event-challenge').finish(score.total),
      player: 'Guest',
      games: games.map(({ id, mode, points, completedAt }) => ({ id, mode, points, completedAt })),
    }
    expect(isEventEntry(legacy)).toBe(true)
  })
})