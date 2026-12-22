import { describe, expect, it } from 'vitest'
import {
  pointsEarned,
  scoreReaction,
  summarize,
  type ReactionRound,
} from '../../src/features/modes/reaction-test/scoring'

const early = { kind: 'false-start' } as const
const miss = { kind: 'missed' } as const
const hit = (timeMs: number): ReactionRound => ({ kind: 'valid', timeMs })

describe('Reaction Test scoring', () => {
  it.each([
    [0.5, 600], [100, 600], [101, 599], [200, 540], [250, 512],
    [400, 432], [1550, 75], [2400, 5], [2999.99, 1],
  ])('awards %d ms the expected number of points', (timeMs, points) => {
    expect(scoreReaction(timeMs)).toBe(points)
    expect(pointsEarned(hit(timeMs))).toBe(points)
  })

  it.each([undefined, null, '200', NaN, Infinity, -Infinity, -1, 0, 3000, 5000])(
    'refuses invalid or expired reactions (%s)', (value) => {
      expect(() => scoreReaction(value as number)).toThrow(RangeError)
      expect(() => summarize([hit(value as number)])).toThrow(RangeError)
    },
  )

  it('never awards more for a slower time anywhere in the response window', () => {
    const scores = Array.from({ length: 2999 }, (_, i) => scoreReaction(i + 1))
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
    expect(scores.every((points) => Number.isInteger(points) && points >= 1 && points <= 600)).toBe(true)
  })

  it('applies penalties independently of order and never awards points for a miss', () => {
    expect(pointsEarned(early)).toBe(0)
    expect(pointsEarned(miss)).toBe(0)
    expect(summarize([early, hit(200)]).total).toBe(440)
    expect(summarize([hit(200), early, miss]).total).toBe(440)
    expect(summarize([early, early, hit(1550)]).total).toBe(0)
  })

  it('computes the average and best using only actual, unrounded valid times', () => {
    expect(summarize([early, hit(200.25), miss, hit(250.75), miss])).toEqual({
      total: scoreReaction(200.25) + scoreReaction(250.75) - 100,
      valid: 2, falseStarts: 1, missed: 2, averageMs: 225.5, bestMs: 200.25, grade: 'F',
    })
  })

  it('has no best or average without a valid reaction', () => {
    expect(summarize([miss, miss, early, early, miss])).toEqual({
      total: 0, valid: 0, falseStarts: 2, missed: 3, averageMs: null, bestMs: null, grade: 'F',
    })
  })

  it('caps a perfect run at 3,000 and rejects extra or malformed rounds', () => {
    const perfect = Array.from({ length: 5 }, () => hit(100))
    expect(summarize(perfect).total).toBe(3000)
    expect(() => summarize([...perfect, miss])).toThrow(RangeError)
    expect(() => summarize([{} as ReactionRound])).toThrow(TypeError)
  })

  it.each([[200, 'S'], [300, 'A'], [400, 'B'], [500, 'C'], [600, 'D'], [1000, 'F']] as const)(
    'grades five %d ms reactions as %s', (ms, grade) => {
      expect(summarize(Array.from({ length: 5 }, () => hit(ms))).grade).toBe(grade)
    },
  )
})
