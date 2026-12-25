import { readLocal, writeLocal } from '../../services/storage'

export const MAX_NICKNAME = 16
export const GUEST = 'Guest'
export const GUEST_SEQUENCE_KEY = 'c9-reaction-rush:guest-sequence:v1'

const individualLeaderboardKey = 'c9-reaction-rush:leaderboard:v1'
const eventLeaderboardKey = 'c9-reaction-rush:event-leaderboard:v1'
let volatileGuestSequence = 0
let volatileSequenceActive = false

/** Keep the public device-local label short and free of control or direction overrides. */
export function playerName(input: string): string | null {
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ')
  if (!name) return GUEST
  if (name.length > MAX_NICKNAME || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]*$/u.test(name)) return null
  return name
}

function isGuestSequence(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function savedGuestSequence(): number {
  let highest = 0
  for (const key of [individualLeaderboardKey, eventLeaderboardKey]) {
    try {
      const entries: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
      if (!Array.isArray(entries)) continue
      for (let index = 0; index < entries.length; index += 1) {
        const entry: unknown = entries[index]
        if (typeof entry !== 'object' || entry === null || !('player' in entry) || typeof entry.player !== 'string') continue
        const match = /^Guest ([1-9]\d*)$/u.exec(entry.player)
        const sequence = match ? Number(match[1]) : 0
        if (Number.isSafeInteger(sequence)) highest = Math.max(highest, sequence)
      }
    } catch {
      // An unreadable leaderboard must not prevent a new game from starting.
    }
  }
  return highest
}

/** Assigns a durable, increasing label to blank-name sessions on this device. */
export function nextGuestName(): string {
  const { value } = readLocal(GUEST_SEQUENCE_KEY, 0, isGuestSequence)
  const sequence = Math.max(value, savedGuestSequence(), volatileSequenceActive ? volatileGuestSequence : 0) + 1
  const next = Number.isSafeInteger(sequence) ? sequence : Date.now()
  const saved = writeLocal(GUEST_SEQUENCE_KEY, next)
  volatileGuestSequence = next
  volatileSequenceActive = !saved
  return `${GUEST} ${next}`
}

/** Uses a supplied nickname or allocates a new numbered guest for a blank field. */
export function assignPlayerName(input: string): string | null {
  const name = playerName(input)
  if (!name) return null
  return input.normalize('NFC').trim() ? name : nextGuestName()
}
