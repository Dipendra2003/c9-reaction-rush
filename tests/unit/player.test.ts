import { afterEach, describe, expect, it, vi } from 'vitest'
import { assignPlayerName, GUEST_SEQUENCE_KEY, nextGuestName } from '../../src/features/event/player'

const individualKey = 'c9-reaction-rush:leaderboard:v1'
const eventKey = 'c9-reaction-rush:event-leaderboard:v1'

afterEach(() => {
  localStorage.clear()
  vi.resetModules()
})

describe('player identity', () => {
  it('keeps normalized custom nicknames and allocates numbered names to blank input', () => {
    expect(assignPlayerName('  Alex    K  ')).toBe('Alex K')
    expect(assignPlayerName('   ')).toBe('Guest 1')
    expect(assignPlayerName('')).toBe('Guest 2')
    expect(JSON.parse(localStorage.getItem(GUEST_SEQUENCE_KEY) ?? 'null')).toBe(2)
  })

  it('continues the guest sequence after reloading the player module', async () => {
    expect(nextGuestName()).toBe('Guest 1')
    vi.resetModules()
    const reloaded = await import('../../src/features/event/player')
    expect(reloaded.nextGuestName()).toBe('Guest 2')
  })

  it('does not reuse guest labels found in either saved leaderboard when the counter is absent or invalid', () => {
    localStorage.setItem(individualKey, JSON.stringify([{ player: 'Guest 4' }]))
    localStorage.setItem(eventKey, JSON.stringify([{ player: 'Guest 9' }]))
    localStorage.setItem(GUEST_SEQUENCE_KEY, JSON.stringify(-1))
    expect(nextGuestName()).toBe('Guest 10')
  })

  it('rejects invalid custom nicknames without allocating a guest number', () => {
    expect(assignPlayerName('!invalid')).toBeNull()
    expect(localStorage.getItem(GUEST_SEQUENCE_KEY)).toBeNull()
  })
})