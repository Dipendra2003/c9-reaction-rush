export const ACTIVATE_UPDATE_MESSAGE = 'C9_REACTION_RUSH_ACTIVATE_UPDATE'
export const ACTIVATION_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_ACTIVATION_RESPONSE'
export const CACHE_VERSION_REQUEST_MESSAGE = 'C9_REACTION_RUSH_GET_CACHE_VERSION'
export const CACHE_VERSION_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_CACHE_VERSION'
export const CLIENT_ACTIVITY_REQUEST_MESSAGE = 'C9_REACTION_RUSH_CHECK_CLIENT_ACTIVITY'
export const CLIENT_ACTIVITY_RESPONSE_MESSAGE = 'C9_REACTION_RUSH_CLIENT_ACTIVITY'

export type ActivationSafetyOutcome = 'safe' | 'blocked-gameplay' | 'client-unresponsive' | 'communication-failure'
export type ActivationResponseStatus = 'blocked' | 'accepted' | 'failed'
export interface ActivationResponse {
  status: ActivationResponseStatus
  reason?: Exclude<ActivationSafetyOutcome, 'safe'>
}

export function handleActivationMessage(
  data: unknown,
  waitUntil: (activation: Promise<void>) => void,
  skipWaiting: () => Promise<void>,
  canActivate: () => Promise<ActivationSafetyOutcome> = () => Promise.resolve('safe'),
  respond: (response: ActivationResponse) => void = () => undefined,
) {
  if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== ACTIVATE_UPDATE_MESSAGE) return
  waitUntil((async () => {
    let safety: ActivationSafetyOutcome
    try {
      safety = await canActivate()
    } catch {
      safety = 'communication-failure'
    }
    if (safety !== 'safe') {
      respond({ status: 'blocked', reason: safety })
      return
    }
    respond({ status: 'accepted' })
    try {
      await skipWaiting()
    } catch {
      respond({ status: 'failed' })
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