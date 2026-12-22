import { describe, expect, it } from 'vitest'
import { MAX_SCORE, scorePrecision, type TapOutcome } from '../../src/features/modes/precision-tap/scoring'

function hits(count: number): TapOutcome[] {
  return Array.from({ length: count }, () => 'hit')
}

describe('Precision Tap scoring', () => {
  it('distinguishes no attempts from zero accuracy and never penalizes below zero', () => {
    expect(scorePrecision([])).toEqual({
      total: 0, accuracy: null, hits: 0, misses: 0, expired: 0, streak: 0, bestStreak: 0, grade: 'F',
    })
    expect(scorePrecision(['miss', 'expired', 'expired'])).toEqual({
      total: 0, accuracy: 0, hits: 0, misses: 3, expired: 2, streak: 0, bestStreak: 0, grade: 'F',
    })
  })

  it('awards 80 per hit and 100 for each non-overlapping block of five', () => {
    expect(scorePrecision(hits(1)).total).toBe(80)
    expect(scorePrecision(hits(4)).total).toBe(320)
    expect(scorePrecision(hits(5)).total).toBe(500)
    expect(scorePrecision(hits(6)).total).toBe(580)
    expect(scorePrecision(hits(10)).total).toBe(1000)
    expect(MAX_SCORE).toBe(3000)
    expect(scorePrecision(hits(30))).toMatchObject({
      total: MAX_SCORE, streak: 30, bestStreak: 30, accuracy: 100, grade: 'S',
    })
  })

  it('scales earned points by exact accuracy before rounding and resets the streak on either miss', () => {
    const outcomes = Object.freeze([...hits(5), 'miss', 'hit', 'expired', 'hit'] as const)
    // Seven hits in nine attempts: 660 × (1 + 7/9) / 2 = 586.666…
    const first = scorePrecision(outcomes)
    expect(first).toEqual({
      total: 587, grade: 'F', hits: 7, misses: 2, expired: 1, streak: 1, bestStreak: 5, accuracy: 78,
    })
    expect(scorePrecision(outcomes)).toEqual(first)
    expect(scorePrecision([...hits(4), 'miss', 'hit']).total).toBe(367)
    expect(scorePrecision([...hits(5), 'expired']).total).toBe(458)
    expect(scorePrecision(['hit', 'miss']).total).toBe(60)
  })

  it.each([
    [28, 2740, 'S'], [25, 2500, 'A'], [22, 2160, 'B'],
    [19, 1820, 'C'], [13, 1240, 'D'], [12, 1160, 'F'],
  ] as const)('assigns the grade for %i hits', (count, total, grade) => {
    expect(scorePrecision(hits(count))).toMatchObject({ total, grade })
  })

  it('rejects impossible outcome counts, missing entries and untyped values', () => {
    expect(() => scorePrecision(hits(31))).toThrow(RangeError)
    expect(() => scorePrecision(new Array<TapOutcome>(2))).toThrow(TypeError)
    for (const invalid of [NaN, Infinity, -Infinity, -1, 0, 1.5, null, undefined, 'perfect', { kind: 'hit' }]) {
      expect(() => scorePrecision([invalid] as TapOutcome[])).toThrow(TypeError)
      expect(() => scorePrecision(invalid as unknown as TapOutcome[])).toThrow(RangeError)
    }
  })
})
