import { afterEach, describe, expect, it, vi } from 'vitest'
import { DURATION_MS, slotAt, spawnTarget, TARGET_COUNT } from '../../src/features/modes/precision-tap/rules'

afterEach(() => { vi.restoreAllMocks() })

describe('Precision Tap difficulty and placement', () => {
  it('fits 30 increasingly difficult windows into exactly 24 seconds', () => {
    expect(TARGET_COUNT).toBe(30)
    expect(DURATION_MS).toBe(24_000)
    expect(slotAt(0)).toEqual({ stage: 1, endMs: 1000, diameter: 88 })
    expect(slotAt(7)).toEqual({ stage: 1, endMs: 8000, diameter: 88 })
    expect(slotAt(8)).toEqual({ stage: 2, endMs: 8800, diameter: 76 })
    expect(slotAt(17)).toEqual({ stage: 2, endMs: 16000, diameter: 76 })
    expect(slotAt(18)).toEqual({ stage: 3, endMs: 16667, diameter: 64 })
    for (let i = 18; i < TARGET_COUNT; i++) {
      expect([666, 667]).toContain(slotAt(i).endMs - slotAt(i - 1).endMs)
    }
    expect(slotAt(29).endMs).toBe(DURATION_MS)
  })

  it('rejects invalid indices', () => {
    for (const value of [NaN, Infinity, -1, 0.5, TARGET_COUNT]) {
      expect(() => slotAt(value)).toThrow(RangeError)
      expect(() => spawnTarget(value)).toThrow(RangeError)
    }
  })

  it('can reach all nine cells, stays in bounds and never immediately repeats a cell', () => {
    const sample = vi.spyOn(Math, 'random')
    for (let i = 0; i < 9; i++) {
      sample.mockReturnValue((i + 0.5) / 9)
      const first = spawnTarget(0)
      expect(first.digit).toBe(i + 1)
      const possible = new Set<number>()
      for (let j = 0; j < 6; j++) {
        sample.mockReturnValueOnce((j + 0.5) / 6).mockReturnValueOnce(0).mockReturnValueOnce(0.99999999)
        const next = spawnTarget(1, first)
        possible.add(next.digit)
        expect(next.digit).not.toBe(first.digit)
        expect(Math.abs(first.x - next.x)).toBeGreaterThanOrEqual(30)
        for (const position of [next.x, next.y]) {
          expect(position).toBeGreaterThanOrEqual(5)
          expect(position).toBeLessThan(95)
        }
      }
      expect(possible.size).toBe(6)
    }
  })
})
