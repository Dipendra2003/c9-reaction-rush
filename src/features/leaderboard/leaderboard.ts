import { compareScores, type ScoreEntry, type ScoreRecord } from '../../game/scoring'
import { readLocal, writeLocal, type LocalRead } from '../../services/storage'
import { isHistoricalScoreEntry, type HistoricalScoreEntry, type ResultDetails } from './resultDetails'

export type { HistoricalScoreEntry, ScoreEntry }

export function createLeaderboard<T extends ScoreRecord>(
  key: string,
  isEntry: (value: unknown) => value is T,
  attemptIds: (entry: T) => string[] = (entry) => [entry.id],
) {
  function isLeaderboard(value: unknown): value is T[] {
    if (!Array.isArray(value) || !value.every(isEntry)) return false
    const ids = value.flatMap(attemptIds)
    return new Set(ids).size === ids.length
  }

  function read(): LocalRead<readonly T[]> {
    const { value, error } = readLocal(key, [], isLeaderboard)
    return { value: value.sort(compareScores), error }
  }

  function record(entry: T): boolean {
    const { value, error } = read()
    // Never replace unreadable history or count a completed attempt twice.
    const next = [...value, entry]
    return !error && isLeaderboard(next) && writeLocal(key, next)
  }

  return { read, record }
}

export const { read: readLeaderboard, record: recordScore } = createLeaderboard(
  'c9-reaction-rush:leaderboard:v1', isHistoricalScoreEntry,
)

export type ScoreDestination = 'individual' | 'event'
export type GameCompletion = Readonly<{ entry: HistoricalScoreEntry; saved: boolean }>

// The event coordinator collects finished entries in memory and saves one combined run.
export function completeGame(
  entry: ScoreEntry,
  destination: ScoreDestination,
  details?: ResultDetails,
  player?: string,
): GameCompletion {
  const completedEntry = {
    ...entry,
    ...(details ? { details } : {}),
    ...(destination === 'individual' && player ? { player } : {}),
  }
  return { entry: completedEntry, saved: destination === 'individual' && recordScore(completedEntry) }
}
