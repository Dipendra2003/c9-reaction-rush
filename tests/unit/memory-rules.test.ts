import { describe, expect, it } from 'vitest'
import { generatePattern, isTile, sequenceLength, TILES } from '../../src/features/modes/memory-flash/rules'

describe('Memory Flash patterns', () => {
  it('draws a repeatable 12-tile pattern without adjacent repeats, even with constant samples', () => {
    const low = generatePattern(() => 0)
    expect(low).toEqual([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2])
    expect(generatePattern(() => 0)).toEqual(low)
    expect(generatePattern(() => 0.99999999)).toEqual([9, 8, 9, 8, 9, 8, 9, 8, 9, 8, 9, 8])
  })

  it('reaches every starting tile and each legal successor with injected samples', () => {
    for (const first of TILES) {
      const next = new Set<number>()
      for (let k = 0; k < 8; k++) {
        const draws = [(first - .5) / 9, (k + .5) / 8]
        const pattern = generatePattern(() => draws.shift() ?? 0.5)
        expect(pattern[0]).toBe(first)
        expect(pattern.every((tile, i) => isTile(tile) && tile !== pattern[i - 1])).toBe(true)
        const second = pattern[1]
        if (second !== undefined) next.add(second)
      }
      expect([...next]).toEqual(TILES.filter((tile) => tile !== first))
    }
  })

  it('rejects invalid random samples instead of exposing an invalid tile', () => {
    for (const sample of [NaN, Infinity, -Infinity, -0.01, 1, 2]) {
      expect(() => generatePattern(() => sample)).toThrow(RangeError)
    }
    for (const value of [0, -1, 10, NaN, Infinity, 2.5, '1', undefined, null]) {
      expect(isTile(value)).toBe(false)
    }
  })

  it('grows by exactly one tile from 3 to 12 and rejects invalid levels', () => {
    expect(Array.from({ length: 10 }, (_, i) => sequenceLength(i + 1)))
      .toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    for (const level of [-1, 0, 1.1, 11, Infinity, NaN]) {
      expect(() => sequenceLength(level)).toThrow(RangeError)
    }
  })
})
