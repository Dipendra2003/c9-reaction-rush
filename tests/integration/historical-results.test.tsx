import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from '../../src/app/App'
import { historicalResultHref, leaderboardHref } from '../../src/app/navigation'
import { scoreEvent } from '../../src/features/event/scoring'
import { eventLeaderboard, type EventEntry } from '../../src/features/leaderboard/eventLeaderboard'
import { completeGame, readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import { scoreMemory } from '../../src/features/modes/memory-flash/scoring'
import { scorePrecision } from '../../src/features/modes/precision-tap/scoring'
import { summarize, type ReactionRound } from '../../src/features/modes/reaction-test/scoring'
import { GameSession } from '../../src/game/session'
import type { RankingId } from '../../src/game/engine'

const modes = ['event-challenge', 'reaction-test', 'precision-tap', 'memory-flash'] as const
const roundDetails: ReactionRound[] = Array.from({ length: 5 }, () => ({ kind: 'valid', timeMs: 100 }))
const tapDetails = Array.from({ length: 30 }, () => 'hit' as const)
const memoryDetails = {
  kind: 'memory-flash' as const,
  cleared: 0,
  ending: { kind: 'wrong' as const, expected: 1 as const, selected: 2 as const, matched: 0 },
  elapsedMs: 5000,
}

function setRoute(href: string) {
  window.history.replaceState(null, '', `/${href}`)
}

function seedResults() {
  const reaction = completeGame(
    new GameSession('reaction-test').finish(summarize(roundDetails).total),
    'individual',
    { kind: 'reaction-test', rounds: roundDetails },
    'Reaction History',
  ).entry
  const precision = completeGame(
    new GameSession('precision-tap').finish(scorePrecision(tapDetails).total),
    'individual',
    { kind: 'precision-tap', outcomes: tapDetails },
    'Tap History',
  ).entry
  const memory = completeGame(
    new GameSession('memory-flash').finish(scoreMemory(0).total),
    'individual',
    memoryDetails,
    'Memory History',
  ).entry
  const eventGames = [
    completeGame(new GameSession('reaction-test').finish(summarize(roundDetails).total), 'event',
      { kind: 'reaction-test', rounds: roundDetails }).entry,
    completeGame(new GameSession('precision-tap').finish(scorePrecision(tapDetails).total), 'event',
      { kind: 'precision-tap', outcomes: tapDetails }).entry,
    completeGame(new GameSession('memory-flash').finish(scoreMemory(0).total), 'event', memoryDetails).entry,
  ]
  const eventScore = scoreEvent(eventGames)
  const event: EventEntry = {
    ...new GameSession('event-challenge').finish(eventScore.total),
    player: 'Event History',
    games: eventGames,
    details: { kind: 'event-challenge', elapsedMs: 60_000 },
  }
  expect(eventLeaderboard.record(event)).toBe(true)
  return {
    'event-challenge': event,
    'reaction-test': reaction,
    'precision-tap': precision,
    'memory-flash': memory,
  } satisfies Record<RankingId, { id: string; points: number; mode: RankingId }>
}

beforeEach(() => setRoute('#/'))

describe('leaderboard historical results', () => {
  it.each(modes)('opens the saved %s result from its score and after a page reload', async (mode) => {
    const saved = seedResults()[mode]
    setRoute(leaderboardHref(mode))
    const originalIndividual = localStorage.getItem('c9-reaction-rush:leaderboard:v1')
    const originalEvents = localStorage.getItem('c9-reaction-rush:event-leaderboard:v1')
    const view = render(<App />)

    const scoreLink = screen.getByRole('link', { name: /View .* point .* result/ })
    expect(screen.getByRole('table')).toHaveTextContent(
      mode === 'event-challenge' ? 'Event History' : mode === 'reaction-test' ? 'Reaction History' :
        mode === 'precision-tap' ? 'Tap History' : 'Memory History',
    )
    const href = historicalResultHref(mode, saved.id)
    expect(scoreLink).toHaveAttribute('href', href)
    fireEvent.click(scoreLink)
    expect(await screen.findByText('Historical result · Read-only', {}, { timeout: 5000 })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to leaderboard' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /retry|play again/i })).not.toBeInTheDocument()
    if (mode === 'memory-flash') {
      expect(screen.getByRole('list', { name: 'Level breakdown' })).toBeVisible()
    } else {
      expect(screen.getByText(mode === 'reaction-test' ? 'Round breakdown' :
        mode === 'precision-tap' ? 'Stage breakdown' : '3 of 3 complete')).toBeVisible()
    }
    expect(localStorage.getItem('c9-reaction-rush:leaderboard:v1')).toBe(originalIndividual)
    expect(localStorage.getItem('c9-reaction-rush:event-leaderboard:v1')).toBe(originalEvents)

    view.unmount()
    setRoute(href)
    render(<App />)
    expect(await screen.findByText('Historical result · Read-only', {}, { timeout: 5000 })).toBeVisible()
    expect(localStorage.getItem('c9-reaction-rush:leaderboard:v1')).toBe(originalIndividual)
    expect(localStorage.getItem('c9-reaction-rush:event-leaderboard:v1')).toBe(originalEvents)
  })

  it.each(modes)('shows unavailable details for a legacy %s record without changing storage', async (mode) => {
    if (mode === 'event-challenge') {
      const games = [
        new GameSession('reaction-test').finish(0),
        new GameSession('precision-tap').finish(0),
        new GameSession('memory-flash').finish(0),
      ]
      const legacy: EventEntry = {
        ...new GameSession('event-challenge').finish(0), player: 'Guest', games,
      }
      expect(eventLeaderboard.record(legacy)).toBe(true)
      setRoute(historicalResultHref(mode, legacy.id))
    } else {
      const legacy = new GameSession(mode).finish(0)
      expect(recordScore(legacy)).toBe(true)
      setRoute(historicalResultHref(mode, legacy.id))
    }

    const beforeIndividual = localStorage.getItem('c9-reaction-rush:leaderboard:v1')
    const beforeEvents = localStorage.getItem('c9-reaction-rush:event-leaderboard:v1')
    render(<App />)
    expect(await screen.findByText('Details unavailable for this run.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to leaderboard' })).toHaveAttribute('href', leaderboardHref(mode))
    expect(localStorage.getItem('c9-reaction-rush:leaderboard:v1')).toBe(beforeIndividual)
    expect(localStorage.getItem('c9-reaction-rush:event-leaderboard:v1')).toBe(beforeEvents)
    expect(mode === 'event-challenge' ? eventLeaderboard.read().error : readLeaderboard().error).toBeNull()
  })
})