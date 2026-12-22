import { isModeId, type ModeId } from './engine'

export type ScoreRecord = Readonly<{
  id: string
  points: number
  completedAt: number
}>

export type ScoreEntry = ScoreRecord & { readonly mode: ModeId }

export function isValidPoints(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isTimestamp(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    Number.isFinite(new Date(value).getTime())
  )
}

export function isScoreRecord(value: unknown): value is ScoreRecord {
  if (typeof value !== 'object' || value === null) return false
  return (
    'id' in value && typeof value.id === 'string' && value.id.trim() !== '' &&
    'points' in value && isValidPoints(value.points) &&
    'completedAt' in value && isTimestamp(value.completedAt)
  )
}

export function isScoreEntry(value: unknown): value is ScoreEntry {
  return isScoreRecord(value) && 'mode' in value && isModeId(value.mode)
}

// Earlier completions win ties. Stable sort preserves arrival order in the same millisecond.
export function compareScores(a: ScoreRecord, b: ScoreRecord): number {
  return b.points - a.points || a.completedAt - b.completedAt
}
