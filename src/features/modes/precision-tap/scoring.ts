import { TARGET_COUNT } from './rules'

export type TapOutcome = 'hit' | 'miss' | 'expired'

const HIT_POINTS = 80
const BLOCK_LENGTH = 5
const BLOCK_BONUS = 100
export const MAX_SCORE = TARGET_COUNT * HIT_POINTS + Math.floor(TARGET_COUNT / BLOCK_LENGTH) * BLOCK_BONUS

function gradeFor(points: number) {
  if (points >= 2700) return 'S'
  if (points >= 2400) return 'A'
  if (points >= 2100) return 'B'
  if (points >= 1800) return 'C'
  if (points >= 1200) return 'D'
  return 'F'
}

/**
 * One outcome per resolved target. Deriving stats from the ordered outcomes
 * prevents inconsistent totals, streaks or caller-supplied accuracy.
 * Each clean block of five earns 100 extra. Accuracy scales the entire
 * subtotal from 50% to 100%, with rounding only at the end.
 */
export function scorePrecision(outcomes: readonly TapOutcome[]) {
  if (!Array.isArray(outcomes) || outcomes.length > TARGET_COUNT) {
    throw new RangeError('Expected at most ' + TARGET_COUNT + ' target outcomes')
  }

  let hits = 0
  let streak = 0
  let bestStreak = 0
  let blocks = 0
  let expired = 0
  for (const outcome of outcomes) {
    if (outcome === 'hit') {
      hits++
      streak++
      bestStreak = Math.max(bestStreak, streak)
      if (streak % BLOCK_LENGTH === 0) blocks++
    } else if (outcome === 'miss' || outcome === 'expired') {
      streak = 0
      if (outcome === 'expired') expired++
    } else {
      throw new TypeError('Invalid target outcome')
    }
  }

  const resolved = outcomes.length
  const subtotal = hits * HIT_POINTS + blocks * BLOCK_BONUS
  // Equivalent to round(subtotal × (1 + hits / resolved) / 2).
  const total = resolved ? Math.round(subtotal * (resolved + hits) / (2 * resolved)) : 0
  return {
    hits,
    misses: resolved - hits,
    expired,
    streak,
    bestStreak,
    accuracy: resolved ? Math.round(100 * hits / resolved) : null,
    total,
    grade: gradeFor(total),
  }
}
