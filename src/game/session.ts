import type { ModeId, RankingId } from './engine'
import { isValidPoints, type ScoreRecord } from './scoring'

type SessionState = 'active' | 'completed' | 'cancelled'

/** One attempt. Modes supply final points and own their gameplay timing. */
export class GameSession<M extends RankingId = ModeId> {
  // Local HTTP previews on other devices may expose getRandomValues but not randomUUID.
  readonly id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
  readonly mode: M
  #state: SessionState = 'active'

  constructor(mode: M) {
    this.mode = mode
  }

  get state(): SessionState {
    return this.#state
  }

  finish(points: number): ScoreRecord & { readonly mode: M } {
    this.#requireActive()
    if (!isValidPoints(points)) throw new RangeError('Expected non-negative whole points')
    this.#state = 'completed'
    return { id: this.id, mode: this.mode, points, completedAt: Date.now() }
  }

  cancel(): void {
    this.#requireActive()
    this.#state = 'cancelled'
  }

  #requireActive(): void {
    if (this.#state !== 'active') throw new Error('Session already ended')
  }
}
