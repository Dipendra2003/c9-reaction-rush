import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLIENT_ACTIVITY_REQUEST_MESSAGE, CLIENT_ACTIVITY_RESPONSE_MESSAGE } from '../../src/offline/protocol'
import { canActivateSafely, type SafetyProbeClient } from '../../src/offline/worker/safety'

class TestMessageChannel {
  port1 = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    close: vi.fn(),
  }

  port2 = {
    postMessage: (data: unknown) => queueMicrotask(() => this.port1.onmessage?.({ data })),
    close: vi.fn(),
  }
}

function clientReply(active: boolean) {
  return {
    postMessage(message: { requestId: string }, ports?: Transferable[]) {
      const port = ports?.[0] as unknown as TestMessageChannel['port2']
      port.postMessage({ type: CLIENT_ACTIVITY_RESPONSE_MESSAGE, requestId: message.requestId, active })
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('waiting worker client safety checks', () => {
  it('allows activation only when every client confirms it is idle', async () => {
    vi.stubGlobal('MessageChannel', TestMessageChannel)
    expect(await canActivateSafely([clientReply(false), clientReply(false)])).toBe(true)
    expect(await canActivateSafely([clientReply(false), clientReply(true)])).toBe(false)
  })

  it('fails closed when a client is stale, malformed, or unresponsive', async () => {
    vi.stubGlobal('MessageChannel', TestMessageChannel)
    const stale = {
      postMessage(_message: { requestId: string }, ports?: Transferable[]) {
        const port = ports?.[0] as unknown as TestMessageChannel['port2']
        port.postMessage({ type: CLIENT_ACTIVITY_RESPONSE_MESSAGE, requestId: 'stale-request', active: false })
      },
    }
    const noReply: SafetyProbeClient = { postMessage: vi.fn() }

    expect(await canActivateSafely([stale], 5)).toBe(false)
    expect(await canActivateSafely([noReply], 5)).toBe(false)
    expect(await canActivateSafely([])).toBe(true)
    expect(CLIENT_ACTIVITY_REQUEST_MESSAGE).toBe('C9_REACTION_RUSH_CHECK_CLIENT_ACTIVITY')
  })
})