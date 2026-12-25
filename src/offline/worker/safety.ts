import { CLIENT_ACTIVITY_REQUEST_MESSAGE, CLIENT_ACTIVITY_RESPONSE_MESSAGE } from '../protocol'

let nextRequestId = 0

export interface SafetyProbeClient {
  postMessage(message: unknown, transfer?: Transferable[]): void
}

/** A missing, stale, or active client reply is treated as unsafe. */
export async function canActivateSafely(
  clients: readonly SafetyProbeClient[],
  timeoutMs = 2_000,
): Promise<boolean> {
  if (clients.length === 0) return true

  const results = await Promise.all(clients.map((client) => new Promise<boolean>((resolve) => {
    let settled = false
    let channel: MessageChannel | undefined
    const requestId = `${Date.now()}-${++nextRequestId}`
    const finish = (safe: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      channel?.port1.close()
      resolve(safe)
    }
    const timeout = setTimeout(() => finish(false), timeoutMs)

    try {
      channel = new MessageChannel()
      channel.port1.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (typeof data !== 'object' || data === null || !('type' in data) || data.type !== CLIENT_ACTIVITY_RESPONSE_MESSAGE) {
          finish(false)
          return
        }
        if (!('requestId' in data) || data.requestId !== requestId || !('active' in data) || typeof data.active !== 'boolean') {
          finish(false)
          return
        }
        finish(!data.active)
      }
      client.postMessage({ type: CLIENT_ACTIVITY_REQUEST_MESSAGE, requestId }, [channel.port2])
    } catch {
      finish(false)
    }
  })))

  return results.every(Boolean)
}