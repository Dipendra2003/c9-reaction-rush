import { afterEach, describe, expect, it, vi } from 'vitest'
import { readLeaderboard, recordScore } from '../../src/features/leaderboard/leaderboard'
import { readSettings, saveSettings } from '../../src/features/settings/settings'
import { GameSession } from '../../src/game/session'
import { playFeedback } from '../../src/services/audio'

const settingsKey = 'c9-reaction-rush:settings:v1'
const leaderboardKey = 'c9-reaction-rush:leaderboard:v1'
const defaults = { sound: true, reducedMotion: false }

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('local preferences', () => {
  it('uses defaults on first visit, then restores both saved preferences', () => {
    expect(readSettings()).toEqual({ value: defaults, error: null })
    const changed = { sound: false, reducedMotion: true }
    expect(saveSettings(changed)).toBe(true)
    expect(readSettings()).toEqual({ value: changed, error: null })
  })

  it.each(['{', 'null', '{"sound":1,"reducedMotion":false}'])(
    'reports invalid stored settings without overwriting them (%s)',
    (raw) => {
      window.localStorage.setItem(settingsKey, raw)
      expect(readSettings()).toEqual({ value: defaults, error: 'invalid' })
      expect(window.localStorage.getItem(settingsKey)).toBe(raw)
    },
  )

  it('reports blocked storage without throwing or promising a save', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError')
    })
    expect(readSettings()).toEqual({ value: defaults, error: 'unavailable' })
    expect(saveSettings(defaults)).toBe(false)
    expect(readLeaderboard()).toEqual({ value: [], error: 'unavailable' })
  })

  it('preserves earlier settings when a later save runs out of space', () => {
    const initial = { sound: false, reducedMotion: false }
    expect(saveSettings(initial)).toBe(true)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError')
    })
    expect(saveSettings(defaults)).toBe(false)
    expect(readSettings()).toEqual({ value: initial, error: null })
  })

  it('handles browsers without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    await expect(playFeedback()).resolves.toBe(false)
  })
})

describe('local leaderboard', () => {
  it('starts empty, ranks by points, breaks ties by completion time and rejects replays', () => {
    expect(readLeaderboard()).toEqual({ value: [], error: null })
    const lower = new GameSession('memory-flash').finish(8)
    const later = { ...new GameSession('memory-flash').finish(12), completedAt: 20 }
    const first = { ...new GameSession('memory-flash').finish(12), completedAt: 10 }

    for (const score of [lower, later, first]) expect(recordScore(score)).toBe(true)
    expect(recordScore({ ...lower, points: 100 })).toBe(false)
    expect(readLeaderboard()).toEqual({ value: [first, later, lower], error: null })
  })

  it('rejects invalid points and preserves unreadable history', () => {
    const result = new GameSession('reaction-test').finish(8)
    expect(recordScore({ ...result, points: -2 })).toBe(false)
    for (const invalid of [
      [{ ...result, mode: 'unknown' }],
      [{ ...result, completedAt: -1 }],
      [{ ...result, id: '' }],
      [result, result],
    ]) {
      const raw = JSON.stringify(invalid)
      window.localStorage.setItem(leaderboardKey, raw)
      expect(readLeaderboard()).toEqual({ value: [], error: 'invalid' })
      expect(recordScore(result)).toBe(false)
      expect(window.localStorage.getItem(leaderboardKey)).toBe(raw)
    }
  })
})
