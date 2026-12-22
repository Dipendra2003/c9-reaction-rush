import { modeIds, type ModeId } from '../../game/engine'
import { isScoreEntry, isValidPoints, type ScoreEntry } from '../../game/scoring'
import { MAX_SCORE as reactionMax } from '../modes/reaction-test/scoring'
import { MAX_SCORE as precisionMax } from '../modes/precision-tap/scoring'
import { MAX_SCORE as memoryMax } from '../modes/memory-flash/scoring'

const caps: Record<ModeId, number> = {
  'reaction-test': reactionMax,
  'precision-tap': precisionMax,
  'memory-flash': memoryMax,
}

export const GAME_WEIGHT = 3_000
export const EVENT_MAX = GAME_WEIGHT * modeIds.length

export function eventGrade(total: number) {
  if (!isValidPoints(total) || total > EVENT_MAX) throw new RangeError('Invalid event total')
  if (total >= 8100) return { grade: 'S', label: 'Elite' }
  if (total >= 7200) return { grade: 'A', label: 'Excellent' }
  if (total >= 6300) return { grade: 'B', label: 'Strong' }
  if (total >= 5400) return { grade: 'C', label: 'Steady' }
  if (total >= 3600) return { grade: 'D', label: 'Developing' }
  return { grade: 'F', label: 'Warming up' }
}

export function isEventGames(value: unknown): value is readonly ScoreEntry[] {
  if (!Array.isArray(value) || value.length !== modeIds.length) return false
  const modes = new Set<ModeId>()
  const ids = new Set<string>()
  for (const game of value) {
    if (!isScoreEntry(game) || game.points > caps[game.mode]) return false
    modes.add(game.mode)
    ids.add(game.id)
  }
  return modes.size === modeIds.length && ids.size === modeIds.length
}

/** Equal weight per mode. All current caps are 3,000, so every point is retained. */
export function scoreEvent(games: readonly ScoreEntry[]) {
  if (!isEventGames(games)) throw new RangeError('Expected one completed score per game')
  const total = games.reduce((sum, game) =>
    sum + Math.round(game.points * GAME_WEIGHT / caps[game.mode]), 0)
  return { total, ...eventGrade(total) }
}
