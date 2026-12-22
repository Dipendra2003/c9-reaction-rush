import { isScoreRecord, type ScoreEntry, type ScoreRecord } from '../../game/scoring'
import { playerName } from '../event/player'
import { isEventGames, scoreEvent } from '../event/scoring'
import { createLeaderboard } from './leaderboard'

export type EventEntry = ScoreRecord & Readonly<{
  mode: 'event-challenge'
  player: string
  games: readonly ScoreEntry[]
}>

export function isEventEntry(value: unknown): value is EventEntry {
  return isScoreRecord(value) &&
    'mode' in value && value.mode === 'event-challenge' &&
    'player' in value && typeof value.player === 'string' && playerName(value.player) === value.player &&
    'games' in value && isEventGames(value.games) &&
    value.games.every((game) => game.id !== value.id) &&
    scoreEvent(value.games).total === value.points
}

export const eventLeaderboard = createLeaderboard(
  'c9-reaction-rush:event-leaderboard:v1', isEventEntry,
  (entry) => [entry.id, ...entry.games.map((game) => game.id)],
)
