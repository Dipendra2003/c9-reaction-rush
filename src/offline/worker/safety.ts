import { CLIENT_ACTIVITY_REQUEST_MESSAGE, CLIENT_ACTIVITY_RESPONSE_MESSAGE } from '../protocol'
import type { ActivationSafetyOutcome } from '../protocol'

let nextRequestId = 0

export interface SafetyProbeClient {
  postMessage(message: unknown, transfer?: Transferable[]): void
}

type ClientProbeOutcome = 'idle' | 'active' | 'unresponsive' | 'communication-failure'

/** Missing, stale, or active client replies fail closed with a specific reason. */
export async function canActivateSafely(
  clients: readonly SafetyProbeClient[],
  timeoutMs = 2_000,
): Promise<ActivationSafetyOutcome> {
  if (clients.length === 0) return 'safe'

  const results = await Promise.all(clients.map((client) => new Promise<ClientProbeOutcome>((resolve) => {
    let settled = false
    let channel: MessageChannel | undefined
    const requestId = `${Date.now()}-${++nextRequestId}`
    const finish = (outcome: ClientProbeOutcome) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      channel?.port1.close()
      channel?.port2.close()
      resolve(outcome)
    }
    const timeout = setTimeout(() => finish('unresponsive'), timeoutMs)

    try {
      if (typeof MessageChannel === 'undefined') {
        finish('communication-failure')
        return
      }
      channel = new MessageChannel()
      channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== CLIENT_ACTIVITY_RESPONSE_MESSAGE) {
          finish('unresponsive')
          return
        }
        if (!('requestId' in data) || data.requestId !== requestId || !('active' in data) || typeof data.active !== 'boolean') {
          finish('unresponsive')
          return
        }
        finish(data.active ? 'active' : 'idle')
      }
      client.postMessage({ type: CLIENT_ACTIVITY_REQUEST_MESSAGE, requestId }, [channel.port2])
    } catch {
      finish('unresponsive')
    }
  })))

  if (results.includes('active')) return 'blocked-gameplay'
  if (results.includes('communication-failure')) return 'communication-failure'
  if (results.includes('unresponsive')) return 'client-unresponsive'
  return 'safe'
}