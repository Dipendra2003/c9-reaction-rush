import { FALSE_START_PENALTY, pointsEarned, type ReactionRound } from './scoring'

export function milliseconds(timeMs: number | null) {
  if (timeMs === null) return '—'
  // Truncate for display only. A valid sub-deadline reading must not show 3000.
  return (timeMs < 0.1 ? '<0.1' : String(Math.floor(timeMs * 10) / 10)) + ' ms'
}

export function outcomeLabel(round: ReactionRound) {
  switch (round.kind) {
    case 'valid': return 'Valid'
    case 'false-start': return 'False start'
    case 'missed': return 'Missed'
  }
}

export function roundChange(round: ReactionRound) {
  if (round.kind === 'false-start') return '−' + FALSE_START_PENALTY
  if (round.kind === 'missed') return '0'
  return '+' + pointsEarned(round)
}
