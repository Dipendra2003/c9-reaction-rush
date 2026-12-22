import { describe, expect, it, vi } from 'vitest'
import { GameSession } from '../../src/game/session'

describe('GameSession', () => {
  it('creates distinct attempt IDs on HTTP previews without randomUUID', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
    try {
      const first = new GameSession('reaction-test').finish(0)
      const second = new GameSession('reaction-test').finish(0)
      expect(first.id).toMatch(/^\d+(-\d+){3}$/)
      expect(first.id).not.toEqual(second.id)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('produces one result and refuses later transitions', () => {
    const attempt = new GameSession('precision-tap')
    const before = Date.now()
    const result = attempt.finish(0)

    expect(result).toMatchObject({ id: attempt.id, mode: attempt.mode, points: 0 })
    expect(result.completedAt).toBeGreaterThanOrEqual(before)
    expect(result.completedAt).toBeLessThanOrEqual(Date.now())
    expect(attempt.state).toBe('completed')
    expect(() => attempt.finish(15)).toThrow('Session already ended')
    expect(() => attempt.cancel()).toThrow('Session already ended')
  })

  it('cannot score a cancelled session', () => {
    const attempt = new GameSession('memory-flash')
    attempt.cancel()
    expect(attempt.state).toBe('cancelled')
    expect(() => attempt.finish(10)).toThrow('Session already ended')
  })

  it.each([-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid points (%s) without ending the session',
    (points) => {
      const attempt = new GameSession('reaction-test')
      expect(() => attempt.finish(points)).toThrow(RangeError)
      expect(attempt.state).toBe('active')
    },
  )
})
