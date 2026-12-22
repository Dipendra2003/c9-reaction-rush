import { FIRST_LENGTH, LAST_LENGTH, LEVELS, sequenceLength } from './rules'

const TILE_POINTS = 40
export const MAX_SCORE = TILE_POINTS * LEVELS * (FIRST_LENGTH + LAST_LENGTH) / 2

export function levelPoints(level: number) {
  return TILE_POINTS * sequenceLength(level)
}

function gradeFor(total: number) {
  if (total === MAX_SCORE) return 'S'
  if (total >= 2080) return 'A'
  if (total >= 1320) return 'B'
  if (total >= 720) return 'C'
  if (total >= 280) return 'D'
  return 'F'
}

/** Only fully recalled levels count. Wrong answers and timeouts keep prior points.
 * The input is a count because levels must be cleared in order, without skips.
 */
export function scoreMemory(cleared: number) {
  if (!Number.isInteger(cleared) || cleared < 0 || cleared > LEVELS) {
    throw new RangeError('Invalid number of cleared levels')
  }

  let total = 0
  for (let level = 1; level <= cleared; level++) total += levelPoints(level)
  return {
    total,
    grade: gradeFor(total),
    longest: cleared ? sequenceLength(cleared) : 0,
    recalled: total / TILE_POINTS,
  }
}
