import { isScoreRecord, type ScoreRecord } from '../../game/scoring'
import { playerName } from '../event/player'
import { isEventGames, scoreEvent } from '../event/scoring'
import { createLeaderboard } from './leaderboard'
import { hasResultDetails, isHistoricalScoreEntry, type HistoricalScoreEntry } from './resultDetails'

export type EventDetails = Readonly<{ kind: 'event-challenge'; elapsedMs: number }>

export type EventEntry = ScoreRecord & Readonly<{
  mode: 'event-challenge'
  player: string
  games: readonly HistoricalScoreEntry[]
  details?: EventDetails
}>

export function isEventEntry(value: unknown): value is EventEntry {
  if (
    !isScoreRecord(value) ||
    !('mode' in value) || value.mode !== 'event-challenge' ||
    !('player' in value) || typeof value.player !== 'string' || playerName(value.player) !== value.player ||
    !('games' in value) || !isEventGames(value.games) ||
    !value.games.every(isHistoricalScoreEntry) ||
    !value.games.every((game) => game.id !== value.id) ||
    scoreEvent(value.games).total !== value.points
  ) return false

  if (!('details' in value)) return value.games.every((game) => !hasResultDetails(game))
  const details = value.details
  return typeof details === 'object' && details !== null &&
    'kind' in details && details.kind === 'event-challenge' &&
    'elapsedMs' in details && typeof details.elapsedMs === 'number' &&
    Number.isFinite(details.elapsedMs) && details.elapsedMs >= 0 &&
    details.elapsedMs <= Number.MAX_SAFE_INTEGER && value.games.every(hasResultDetails)
}

export const eventLeaderboard = createLeaderboard(
  'c9-reaction-rush:event-leaderboard:v1', isEventEntry,
  (entry) => [entry.id, ...entry.games.map((game) => game.id)],
)
