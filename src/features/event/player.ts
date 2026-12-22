export const MAX_NICKNAME = 16
export const GUEST = 'Guest'

/** Keep the public device-local label short and free of control or direction overrides. */
export function playerName(input: string): string | null {
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ')
  if (!name) return GUEST
  if (name.length > MAX_NICKNAME || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]*$/u.test(name)) return null
  return name
}
