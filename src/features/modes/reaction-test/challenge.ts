import { GameSession } from '../../../game/session'
import { completeGame, type GameCompletion, type ScoreDestination } from '../../leaderboard/leaderboard'
import { ROUND_COUNT, TIMEOUT_MS, summarize, type ReactionRound } from './scoring'

const nextCount = { 3: 2, 2: 1, 1: 'GO' } as const
const minWait = 1_500
const maxWait = 4_000

type TimedPhase =
  | { phase: 'countdown'; count: 3 | 2 | 1 | 'GO' }
  | { phase: 'waiting' }
  | { phase: 'go'; startedAt: number; remainingMs: number }

type Phase =
  | { phase: 'ready' }
  | TimedPhase
  | { phase: 'interrupted' }
  | { phase: 'result'; result: ReactionRound }
  | ({ phase: 'finished' } & GameCompletion)

export type ReactionState = Readonly<Phase & { rounds: readonly ReactionRound[] }>

function delayFor(phase: TimedPhase) {
  switch (phase.phase) {
    case 'countdown':
      return phase.count === 'GO' ? 500 : 1_000
    case 'waiting':
      return minWait + Math.floor(Math.random() * (maxWait - minWait + 1))
    case 'go':
      // Update the display at 10 Hz. The monotonic clock decides the deadline.
      return Math.min(100, Math.ceil(phase.remainingMs))
  }
}

/** Owns the round transitions for one mounted game. GameSession owns the attempt. */
export class ReactionChallenge {
  readonly #destination: ScoreDestination
  #session: GameSession | undefined
  #state: ReactionState = { phase: 'ready', rounds: [] }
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

  advance(player?: string) {
    const { phase, rounds } = this.#state
    if (phase === 'ready') {
      this.#session = new GameSession('reaction-test')
      if (player) this.#player = player
    } else if (phase !== 'result' && phase !== 'interrupted') {
      return
    }
    this.#enter({ phase: 'countdown', count: 3, rounds })
  }

  respond(): boolean {
    const state = this.#state
    if (state.phase === 'waiting') {
      this.#record({ kind: 'false-start' })
    } else if (state.phase === 'go') {
      const timeMs = performance.now() - state.startedAt
      if (!Number.isFinite(timeMs) || timeMs <= 0) return false
      this.#record(timeMs >= TIMEOUT_MS ? { kind: 'missed' } : { kind: 'valid', timeMs })
    } else {
      return false
    }
    return true
  }

  interrupt() {
    const { phase, rounds } = this.#state
    if (phase === 'countdown' || phase === 'waiting' || phase === 'go') {
      this.#enter({ phase: 'interrupted', rounds })
    }
  }

  reset() {
    if (this.#state.phase === 'ready') return
    this.#session?.cancel()
    this.#session = undefined
    this.#enter({ phase: 'ready', rounds: [] })
  }

  #enter(next: ReactionState) {
    window.clearTimeout(this.#timer)
    this.#timer = undefined
    this.#state = next
    if (next.phase === 'countdown' || next.phase === 'waiting' || next.phase === 'go') {
      this.#timer = window.setTimeout(() => {
        // A cancelled callback may already be queued, even after a restart.
        if (this.#state === next) this.#tick(next)
      }, delayFor(next))
    }
    this.#listeners.forEach((notify) => notify())
  }

  #tick(state: TimedPhase) {
    const { rounds } = this.#state
    switch (state.phase) {
      case 'countdown':
        this.#enter(state.count === 'GO'
          ? { phase: 'waiting', rounds }
          : { phase: 'countdown', count: nextCount[state.count], rounds })
        break
      case 'waiting':
        this.#enter({ phase: 'go', startedAt: performance.now(), remainingMs: TIMEOUT_MS, rounds })
        break
      case 'go': {
        const remainingMs = TIMEOUT_MS - (performance.now() - state.startedAt)
        if (remainingMs <= 0) this.#record({ kind: 'missed' })
        else this.#enter({ ...state, remainingMs, rounds })
        break
      }
    }
  }

  #record(result: ReactionRound) {
    const rounds = [...this.#state.rounds, result]
    if (rounds.length < ROUND_COUNT) {
      this.#enter({ phase: 'result', result, rounds })
      return
    }

    if (!this.#session) throw new Error('Missing active attempt')
    const score = this.#session.finish(summarize(rounds).total)
    this.#session = undefined
    this.#enter({
      phase: 'finished', rounds,
      ...completeGame(score, this.#destination, { kind: 'reaction-test', rounds }, this.#player),
    })
  }
}
