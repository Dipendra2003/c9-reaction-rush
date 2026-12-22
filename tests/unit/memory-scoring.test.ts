import { describe, expect, it } from 'vitest'
import { levelPoints, MAX_SCORE, scoreMemory } from '../../src/features/modes/memory-flash/scoring'

describe('Memory Flash scoring', () => {
  it.each([
    [0, 0, 'F'], [1, 120, 'F'], [2, 280, 'D'], [3, 480, 'D'],
    [4, 720, 'C'], [5, 1000, 'C'], [6, 1320, 'B'], [7, 1680, 'B'],
    [8, 2080, 'A'], [9, 2520, 'A'], [10, 3000, 'S'],
  ] as const)('scores %i fully cleared levels deterministically', (cleared, total, grade) => {
    const stats = scoreMemory(cleared)
    expect(stats).toEqual({ total, grade, longest: cleared ? cleared + 2 : 0, recalled: total / 40 })
    expect(scoreMemory(cleared)).toEqual(stats)
  })

  it('rewards each longer sequence with 40 extra points and caps a perfect run at 3,000', () => {
    expect(MAX_SCORE).toBe(3000)
    let sum = 0
    for (let level = 1; level <= 10; level++) {
      expect(levelPoints(level)).toBe(80 + level * 40)
      sum += levelPoints(level)
      expect(scoreMemory(level).total).toBe(sum)
    }
    expect(sum).toBe(MAX_SCORE)
    expect(scoreMemory(10).recalled).toBe(75)
  })

  it('rejects non-finite, negative, fractional, missing and impossible level counts', () => {
    for (const invalid of [NaN, Infinity, -Infinity, -1, 0.5, 11, undefined, null, '3', {}]) {
      expect(() => scoreMemory(invalid as number)).toThrow(RangeError)
      expect(() => levelPoints(invalid as number)).toThrow(RangeError)
    }
    expect(() => levelPoints(0)).toThrow(RangeError)
  })
})
