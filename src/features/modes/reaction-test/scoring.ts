export const ROUND_COUNT = 5
export const TIMEOUT_MS = 3_000
export const ROUND_MAX = 600
export const MAX_SCORE = ROUND_COUNT * ROUND_MAX
export const FALSE_START_PENALTY = 100
const FULL_CREDIT_MS = 100

export type ReactionRound =
  | { readonly kind: 'valid'; readonly timeMs: number }
  | { readonly kind: 'false-start' }
  | { readonly kind: 'missed' }

/** Cubic falloff from 600 at 100 ms to a minimum of one for a valid response. */
export function scoreReaction(timeMs: number): number {
  if (!Number.isFinite(timeMs) || timeMs <= 0 || timeMs >= TIMEOUT_MS) {
    throw new RangeError('Reaction time must be positive and below the timeout')
  }
  const fraction = (TIMEOUT_MS - timeMs) / (TIMEOUT_MS - FULL_CREDIT_MS)
  return Math.max(1, Math.min(ROUND_MAX, Math.round(ROUND_MAX * fraction ** 3)))
}

export function pointsEarned(round: ReactionRound): number {
  return round.kind === 'valid' ? scoreReaction(round.timeMs) : 0
}

function gradeFor(points: number) {
  if (points >= 2700) return 'S'
  if (points >= 2400) return 'A'
  if (points >= 2100) return 'B'
  if (points >= 1800) return 'C'
  if (points >= 1200) return 'D'
  return 'F'
}

/** Apply penalties to the sum so a false start costs the same in any round. */
export function summarize(rounds: readonly ReactionRound[]) {
  if (rounds.length > ROUND_COUNT) throw new RangeError('Too many rounds')
  const times: number[] = []
  let earned = 0
  let falseStarts = 0
  let missed = 0
  for (const round of rounds) {
    switch (round.kind) {
      case 'valid':
        earned += pointsEarned(round)
        times.push(round.timeMs)
        break
      case 'false-start':
        falseStarts++
        break
      case 'missed':
        missed++
        break
      default:
        throw new TypeError('Unknown round outcome')
    }
  }

  const total = Math.max(0, Math.min(MAX_SCORE, earned - falseStarts * FALSE_START_PENALTY))
  return {
    total,
    grade: gradeFor(total),
    valid: times.length,
    falseStarts,
    missed,
    averageMs: times.length ? times.reduce((sum, time) => sum + time, 0) / times.length : null,
    bestMs: times.length ? Math.min(...times) : null,
  }
}
