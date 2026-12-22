export const STAGE_MS = 8_000
export const STAGES = [
  { count: 8, diameter: 88 },
  { count: 10, diameter: 76 },
  { count: 12, diameter: 64 },
] as const

export const DURATION_MS = STAGES.length * STAGE_MS

// Round absolute boundaries, never individual delays. All 12 final slots fit in 8s.
const slots = STAGES.flatMap(({ count, diameter }, stage) =>
  Array.from({ length: count }, (_, i) => ({
    stage: stage + 1,
    diameter,
    endMs: stage * STAGE_MS + Math.round((i + 1) * STAGE_MS / count),
  })),
)

export const TARGET_COUNT = slots.length

export function slotAt(index: number) {
  const slot = slots[index]
  if (!Number.isInteger(index) || !slot) throw new RangeError('Invalid target index')
  return slot
}

export type Target = Readonly<{
  index: number
  digit: number
  x: number
  y: number
}>

/** Change columns so even a short landscape field requires a fresh aim.
 * Coordinates are percentages of the space left after the target radius and gutter.
 */
export function spawnTarget(index: number, previous?: Target): Target {
  slotAt(index)
  const columns = previous ? 2 : 3
  const draw = Math.floor(Math.random() * columns * 3)
  const row = Math.floor(draw / columns)
  let column = draw % columns
  if (previous && column >= (previous.digit - 1) % 3) column++
  const coordinate = (cell: number) => 5 + cell * 40 + Math.random() * 10
  return {
    index,
    digit: row * 3 + column + 1,
    x: coordinate(column),
    y: coordinate(row),
  }
}
