export const TILES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export type Tile = typeof TILES[number]

export const FIRST_LENGTH = 3
export const LAST_LENGTH = 12
export const LEVELS = LAST_LENGTH - FIRST_LENGTH + 1
export const SESSION_MS = 150_000
export const LIGHT_MS = 550
export const GAP_MS = 250
export const FEEDBACK_MS = 160
export const RESULT_MS = 1_600

export function isTile(value: unknown): value is Tile {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= TILES.length
}

export function sequenceLength(level: number) {
  if (!Number.isInteger(level) || level < 1 || level > LEVELS) throw new RangeError('Invalid level')
  return FIRST_LENGTH + level - 1
}

/** One private pattern per run. Each level reveals one more tile of the same pattern. */
export function generatePattern(random: () => number = Math.random): readonly Tile[] {
  const pattern: Tile[] = []
  for (let i = 0; i < LAST_LENGTH; i++) {
    const sample = random()
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('Random sample must be in [0, 1)')
    }
    // No adjacent repeats. A double tap can never advance two steps.
    const available = TILES.filter((tile) => tile !== pattern.at(-1))
    const tile = available[Math.floor(sample * available.length)]
    if (!isTile(tile)) throw new RangeError('Invalid tile')
    pattern.push(tile)
  }
  return pattern
}
