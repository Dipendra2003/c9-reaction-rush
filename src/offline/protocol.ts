export const ACTIVATE_UPDATE_MESSAGE = 'C9_REACTION_RUSH_ACTIVATE_UPDATE'

export function handleActivationMessage(
  data: unknown,
  waitUntil: (activation: Promise<void>) => void,
  skipWaiting: () => Promise<void>,
) {
  if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== ACTIVATE_UPDATE_MESSAGE) return
  waitUntil(skipWaiting())
}