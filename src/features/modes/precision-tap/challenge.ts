import { GameSession } from '../../../game/session'
import { completeGame, type GameCompletion, type ScoreDestination } from '../../leaderboard/leaderboard'
import { DURATION_MS, slotAt, spawnTarget, TARGET_COUNT, type Target } from './rules'
import { scorePrecision, type TapOutcome } from './scoring'

type Countdown = Readonly<{ phase: 'countdown'; count: 3 | 2 | 1; endsAt: number }>
export type Playing = Readonly<{
  phase: 'playing'
  startedAt: number
  remainingMs: number
  target: Target
  outcomes: readonly TapOutcome[]
}>

export type PrecisionState =
  | Readonly<{ phase: 'ready' | 'interrupted' }>
  | Countdown
  | Playing
  | (Readonly<{ phase: 'results'; outcomes: readonly TapOutcome[] }> & GameCompletion)

export type TapInput =
  | { kind: 'target' }
  | { kind: 'outside' }
  | { kind: 'key'; digit: string }

/** One scheduled wake-up, one session and one accepted input per target. */
export class PrecisionChallenge {
  readonly #destination: ScoreDestination
  #session: GameSession | undefined
  #state: PrecisionState = { phase: 'ready' }
  #timer: number | undefined
  #listeners = new Set<() => void>()
  #player: string | undefined

  constructor(destination: ScoreDestination = 'individual') {
    this.#destination = destination
  }

  getSnapshot = () => this.#state

  subscribe = (notify: () => void) => {
    this.#listeners.add(notify)
    return () => { this.#listeners.delete(notify) }
  }

  start(player?: string) {
    if (document.hidden || this.#state.phase === 'countdown' || this.#state.phase === 'playing') return
    if (player) this.#player = player
    this.#session = new GameSession('precision-tap')
    this.#enter({ phase: 'countdown', count: 3, endsAt: performance.now() + 3_000 })
  }

  retry() {
    this.reset()
    this.start()
  }

  reset() {
    if (this.#state.phase === 'ready') return
    this.#session?.cancel()
    this.#session = undefined
    this.#enter({ phase: 'ready' })
  }

  interrupt() {
    if (!this.#session) return
    this.#session.cancel()
    this.#session = undefined
    this.#enter({ phase: 'interrupted' })
  }

  respond(target: Target, input: TapInput): boolean {
    const state = this.#state
    if (state.phase !== 'playing' || target !== state.target || state.outcomes.length > target.index) return false
    if (document.hidden) {
      this.interrupt()
      return false
    }

    const elapsed = performance.now() - state.startedAt
    if (elapsed >= slotAt(target.index).endMs) {
      // An overdue press belongs to the old target, never the next one.
      this.#advance(state, elapsed)
      return false
    }
    if (input.kind === 'key' && !/^[1-9]$/.test(input.digit)) return false
    const hit = input.kind === 'target' || (input.kind === 'key' && Number(input.digit) === target.digit)
    this.#enter({
      ...state,
      outcomes: [...state.outcomes, hit ? 'hit' : 'miss'],
      remainingMs: DURATION_MS - elapsed,
    })
    return hit
  }

  #enter(next: PrecisionState) {
    window.clearTimeout(this.#timer)
    this.#timer = undefined
    this.#state = next
    if (next.phase === 'countdown' || next.phase === 'playing') {
      const now = performance.now()
      const delay = next.phase === 'countdown'
        ? next.endsAt - (next.count - 1) * 1_000 - now
        : Math.min(100, next.startedAt + slotAt(next.target.index).endMs - now)
      this.#timer = window.setTimeout(() => {
        // A queued callback may survive cancellation or a new attempt.
        if (this.#state !== next) return
        if (document.hidden) this.interrupt()
        else if (next.phase === 'countdown') this.#countDown(next)
        else this.#advance(next, performance.now() - next.startedAt)
      }, Math.max(1, Math.ceil(delay)))
    }
    this.#listeners.forEach((notify) => notify())
  }

  #countDown(state: Countdown) {
    const now = performance.now()
    const remaining = state.endsAt - now
    if (remaining > 0) {
      this.#enter({ ...state, count: remaining > 2_000 ? 3 : remaining > 1_000 ? 2 : 1 })
      return
    }

    this.#enter({
      phase: 'playing',
      startedAt: now,
      remainingMs: DURATION_MS,
      target: spawnTarget(0),
      outcomes: [],
    })
  }

  #advance(state: Playing, elapsed: number) {
    let { target, outcomes } = state
    // A busy main thread can skip several windows. Consume each exactly once.
    while (elapsed >= slotAt(target.index).endMs) {
      if (outcomes.length === target.index) outcomes = [...outcomes, 'expired']
      if (target.index + 1 === TARGET_COUNT) {
        if (!this.#session) throw new Error('Missing active attempt')
        const entry = this.#session.finish(scorePrecision(outcomes).total)
        this.#session = undefined
        this.#enter({
          phase: 'results', outcomes,
          ...completeGame(entry, this.#destination, { kind: 'precision-tap', outcomes }, this.#player),
        })
        return
      }
      target = spawnTarget(target.index + 1, target)
    }
    this.#enter({ ...state, remainingMs: DURATION_MS - elapsed, target, outcomes })
  }
}
