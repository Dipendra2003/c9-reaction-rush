export const ACTIVATE_UPDATE_MESSAGE = 'C9_REACTION_RUSH_ACTIVATE_UPDATE'
export const ACTIVATION_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_ACTIVATION_RESPONSE'
export const CACHE_VERSION_REQUEST_MESSAGE = 'C9_REACTION_RUSH_GET_CACHE_VERSION'
export const CACHE_VERSION_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_CACHE_VERSION'
export const CLIENT_ACTIVITY_REQUEST_MESSAGE = 'C9_REACTION_RUSH_CHECK_CLIENT_ACTIVITY'
export const CLIENT_ACTIVITY_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_CLIENT_ACTIVITY'

export function handleActivationMessage(
  data: unknown,
  waitUntil: (activation: Promise<void>) => void,
  skipWaiting: () => Promise<void>,
  canActivate: () => Promise<boolean> = () => Promise.resolve(true),
  respond: (status: 'blocked' | 'accepted' | 'failed') => void = () => undefined,
) {
  if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== ACTIVATE_UPDATE_MESSAGE) return
  waitUntil((async () => {
    let safe: boolean
    try {
      safe = await canActivate()
    } catch {
      safe = false
    }
    if (!safe) {
      respond('blocked')
      return
    }
    respond('accepted')
    try {
      await skipWaiting()
    } catch {
      respond('failed')
    }
  })())
}

export function handleCacheVersionRequest(
  data: unknown,
  version: string,
  respond: (value: { type: string; version: string }) => void,
) {
  if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== CACHE_VERSION_REQUEST_MESSAGE) return false
  respond({ type: CACHE_VERSION_RESPONSE_MESSAGE, version })
  return true
}