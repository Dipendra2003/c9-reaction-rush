import type { ModeId } from '../../game/engine'
import type { ScoreEntry } from '../../game/scoring'
import { GameSession } from '../../game/session'
import { eventLeaderboard, type EventEntry } from '../leaderboard/eventLeaderboard'
import { MemoryChallenge, type MemoryResult } from '../modes/memory-flash/challenge'
import { PrecisionChallenge } from '../modes/precision-tap/challenge'
import { scorePrecision } from '../modes/precision-tap/scoring'
import { ReactionChallenge } from '../modes/reaction-test/challenge'
import { summarize } from '../modes/reaction-test/scoring'
import { assignPlayerName } from './player'
import { scoreEvent } from './scoring'

type Reaction = { entry: ScoreEntry; stats: ReturnType<typeof summarize> }
type Precision = { entry: ScoreEntry; stats: ReturnType<typeof scorePrecision> }

export type EventReport = Readonly<{
  entry: EventEntry
  score: ReturnType<typeof scoreEvent>
  elapsedMs: number
  reaction: Reaction['stats']
  precision: Precision['stats']
  memory: MemoryResult
  saved: boolean
}>

type Run = {
  session: GameSession<'event-challenge'>
  player: string
  startedAt?: number
  reaction?: Reaction
  precision?: Precision
}

type Playing = { phase: 'playing' } & (
  | { mode: 'reaction-test'; game: ReactionChallenge }
  | { mode: 'precision-tap'; game: PrecisionChallenge }
  | { mode: 'memory-flash'; game: MemoryChallenge }
)

export type ResetReason = 'interrupted' | 'inactive' | 'cancelled'

export type EventState =
  | { phase: 'welcome'; reason?: ResetReason }
  | { phase: 'setup' }
  | { phase: 'intro'; mode: ModeId; player: string; completed: readonly ScoreEntry[] }
  | Playing
  | { phase: 'finishing'; mode: 'memory-flash'; game: MemoryChallenge; report: EventReport }
  | { phase: 'results'; report: EventReport }

/** Owns only the event order and handoff. Each mounted game owns its inputs, rules and timers. */
export class EventChallenge {
  #state: EventState = { phase: 'welcome' }
  #run: Run | undefined
  #unsubscribe: (() => void) | undefined
  #listeners = new Set<() => void>()

  getSnapshot = () => this.#state

  subscribe = (notify: () => void) => {
    this.#listeners.add(notify)
    return () => { this.#listeners.delete(notify) }
  }

  setup() {
    if (this.#state.phase !== 'welcome' && this.#state.phase !== 'results') return
    this.#publish({ phase: 'setup' })
  }

  prepare(nickname: string): boolean {
    if (this.#state.phase !== 'setup') return false
    const player = assignPlayerName(nickname)
    if (!player) return false
    this.#run = { session: new GameSession('event-challenge'), player }
    this.#publish({ phase: 'intro', mode: 'reaction-test', player, completed: [] })
    return true
  }

  startGame() {
    if (this.#state.phase !== 'intro' || !this.#run || document.hidden) return
    const { mode } = this.#state
    switch (mode) {
      case 'reaction-test': {
        const game = new ReactionChallenge('event')
        this.#run.startedAt = performance.now()
        game.advance()
        this.#play({ phase: 'playing', mode, game })
        break
      }
      case 'precision-tap': {
        const game = new PrecisionChallenge('event')
        game.start()
        this.#play({ phase: 'playing', mode, game })
        break
      }
      case 'memory-flash': {
        const game = new MemoryChallenge(Math.random, 'event')
        game.start()
        this.#play({ phase: 'playing', mode, game })
        break
      }
    }
  }

  reset(reason?: ResetReason) {
    this.#detach()
    const state = this.#state
    if (state.phase === 'playing' || state.phase === 'finishing') state.game.reset()
    this.#run?.session.cancel()
    this.#run = undefined
    this.#publish(reason ? { phase: 'welcome', reason } : { phase: 'welcome' })
  }

  #publish(state: EventState) {
    this.#state = state
    this.#listeners.forEach((notify) => notify())
  }

  #detach() {
    this.#unsubscribe?.()
    this.#unsubscribe = undefined
  }

  #play(stage: Playing) {
    this.#unsubscribe = stage.game.subscribe(() => {
      // A late notification cannot complete a different stage or a later player's run.
      if (this.#state !== stage || !this.#run) return
      if (document.hidden || stage.game.getSnapshot().phase === 'interrupted') {
        this.reset('interrupted')
        return
      }
      const run = this.#run
      switch (stage.mode) {
        case 'reaction-test': {
          const state = stage.game.getSnapshot()
          if (state.phase !== 'finished') return
          this.#detach()
          run.reaction = { entry: state.entry, stats: summarize(state.rounds) }
          this.#publish({
            phase: 'intro', mode: 'precision-tap', player: run.player, completed: [state.entry],
          })
          break
        }
        case 'precision-tap': {
          const state = stage.game.getSnapshot()
          if (state.phase !== 'results' || !run.reaction) return
          this.#detach()
          run.precision = { entry: state.entry, stats: scorePrecision(state.outcomes) }
          this.#publish({
            phase: 'intro', mode: 'memory-flash', player: run.player,
            completed: [run.reaction.entry, state.entry],
          })
          break
        }
        case 'memory-flash': {
          const state = stage.game.getSnapshot()
          if (state.phase !== 'results' && state.phase !== 'game-over') return
          this.#detach()
          const report = this.#finish(run, state.result)
          if (state.phase === 'results') {
            this.#publish({ phase: 'results', report })
            return
          }
          // Save at the last input, then let the original success/error cue finish.
          const { game, mode } = stage
          this.#unsubscribe = game.subscribe(() => {
            if (game.getSnapshot().phase !== 'results') return
            this.#detach()
            this.#publish({ phase: 'results', report })
          })
          this.#publish({ phase: 'finishing', mode, game, report })
          break
        }
      }
    })
    this.#publish(stage)
  }

  #finish(run: Run, memory: MemoryResult): EventReport {
    const { startedAt, reaction, precision, session, player } = run
    if (startedAt === undefined || !reaction || !precision) throw new Error('Incomplete event')
    const elapsedMs = performance.now() - startedAt
    const games = [reaction.entry, precision.entry, memory.entry]
    const score = scoreEvent(games)
    const entry = { ...session.finish(score.total), player, games, details: { kind: 'event-challenge' as const, elapsedMs } }
    this.#run = undefined
    return {
      entry, score, elapsedMs, memory, reaction: reaction.stats, precision: precision.stats,
      saved: eventLeaderboard.record(entry),
    }
  }
}
