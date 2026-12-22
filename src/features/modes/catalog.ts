import type { ModeId } from '../../game/engine'
import { memoryFlash } from './memory-flash'
import { precisionTap } from './precision-tap'
import { reactionTest } from './reaction-test'

export const modes = {
  'reaction-test': reactionTest,
  'precision-tap': precisionTap,
  'memory-flash': memoryFlash,
} satisfies Record<ModeId, { name: string; description: string; guide: string; artwork: string }>
