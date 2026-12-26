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
  it('reports whether every client is idle or gameplay is active', async () => {
    vi.stubGlobal('MessageChannel', TestMessageChannel)
    expect(await canActivateSafely([clientReply(false), clientReply(false)])).toBe('safe')
    expect(await canActivateSafely([clientReply(false), clientReply(true)])).toBe('blocked-gameplay')
  })

  it('treats a legacy V3 client without the activity-probe reply as unresponsive and fails closed', async () => {
    vi.stubGlobal('MessageChannel', TestMessageChannel)
    const stale = {
      postMessage(_message: { requestId: string }, ports?: Transferable[]) {
        const port = ports?.[0] as unknown as TestMessageChannel['port2']
        port.postMessage({ type: CLIENT_ACTIVITY_RESPONSE_MESSAGE, requestId: 'stale-request', active: false })
      },
    }
    const noReply: SafetyProbeClient = { postMessage: vi.fn() }

    expect(await canActivateSafely([stale], 5)).toBe('client-unresponsive')
    expect(await canActivateSafely([noReply], 5)).toBe('client-unresponsive')
    expect(await canActivateSafely([])).toBe('safe')
    expect(CLIENT_ACTIVITY_REQUEST_MESSAGE).toBe('C9_REACTION_RUSH_CHECK_CLIENT_ACTIVITY')
  })
})