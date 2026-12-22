export const modeIds = ['reaction-test', 'precision-tap', 'memory-flash'] as const

export type ModeId = (typeof modeIds)[number]
export type RankingId = ModeId | 'event-challenge'

export function isModeId(value: unknown): value is ModeId {
  return modeIds.some((mode) => value === mode)
}
