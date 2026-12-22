import type { MemoryResult } from './challenge'
import { LEVELS } from './rules'

export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function outcome({ ending, cleared }: MemoryResult) {
  switch (ending.kind) {
    case 'complete':
      return { title: 'All clear!', detail: 'You cleared all ' + LEVELS + ' levels.' }
    case 'timeout':
      return { title: 'Time’s up', detail: 'The time limit ended your run. You keep all cleared levels.' }
    case 'wrong':
      return {
        title: 'Wrong tile',
        detail: `Level ${cleared + 1}, step ${ending.matched + 1}. You chose ${ending.selected}. Expected ${ending.expected}.`,
      }
  }
}
