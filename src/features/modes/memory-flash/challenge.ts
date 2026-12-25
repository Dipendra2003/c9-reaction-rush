import { GameSession } from '../../../game/session'
import { completeGame, type GameCompletion, type ScoreDestination } from '../../leaderboard/leaderboard'
import {
  FEEDBACK_MS, GAP_MS, generatePattern, isTile, LEVELS, LIGHT_MS, RESULT_MS,
  sequenceLength, SESSION_MS, type Tile,
} from './rules'
import { scoreMemory } from './scoring'

type Step =
  | { phase: 'countdown'; count: 3 | 2 | 1 }
  | { phase: 'show-sequence'; position: number; active: Tile | null }
  | { phase: 'input-sequence'; matched: number; feedback: Tile | null }
  | { phase: 'round-result'; last: Tile }

type Timed = Step & { level: number; until: number }
export type LiveState = Readonly<Timed & { seconds: number }>

export type MemoryEnding =
  | { kind: 'wrong'; expected: Tile; selected: Tile; matched: number }
  | { kind: 'timeout'; matched: number }
  | { kind: 'complete'; last: Tile }

export type MemoryResult = GameCompletion & Readonly<{
  ending: MemoryEnding
  cleared: number
  elapsedMs: number
}>

export type MemoryState =
  | Readonly<{ phase: 'ready' }>
  | Readonly<{ phase: 'interrupted' }>
  | LiveState
  | Readonly<{ phase: 'game-over'; result: MemoryResult }>
  | Readonly<{ phase: 'results'; result: MemoryResult }>

interface Run {
  session: GameSession
  deadline: number
  pattern: readonly Tile[]
}

export function clearedLevels(state: LiveState) {
  return state.phase === 'round-result' ? state.level : state.level - 1
}

/** The snapshot exposes only the current flash, never the pattern to be recalled. */
export class MemoryChallenge {
  readonly #random: () => number
  readonly #destination: ScoreDestination
  #run: Run | undefined
  #state: MemoryState = { phase: 'ready' }
  #timer: number | undefined
  #listeners = new Set<() => void>()
  #player: string | undefined

  constructor(random: () => number = Math.random, destination: ScoreDestination = 'individual') {
    this.#random = random
    this.#destination = destination
  }

  getSnapshot = () => this.#state

  subscribe = (notify: () => void) => {
    this.#listeners.add(notify)
    return () => { this.#listeners.delete(notify) }
  }

  start(player?: string) {
    if (this.#run || this.#state.phase === 'game-over' || document.hidden) return
    if (player) this.#player = player
    const pattern = generatePattern(this.#random)
    const now = performance.now()
    this.#run = { session: new GameSession('memory-flash'), deadline: now + SESSION_MS, pattern }
    this.#enter({ phase: 'countdown', level: 1, count: 3, until: now + 1000 }, now)
  }

  retry() {
    if (document.hidden) return
    this.reset()
    this.start()
  }

  reset() {
    if (this.#state.phase === 'ready') return
    this.#run?.session.cancel()
    this.#run = undefined
    this.#publish({ phase: 'ready' })
  }

  interrupt() {
    if (this.#state.phase === 'game-over') {
      this.#publish({ phase: 'results', result: this.#state.result })
    } else if (this.#run) {
      this.#run.session.cancel()
      this.#run = undefined
      this.#publish({ phase: 'interrupted' })
    }
  }

  /** The caller passes the snapshot that received the press. Old event handlers
   * cannot select a tile in a later step, even if the level and tile match.
   */
  select(state: MemoryState, tile: number): 'ignored' | 'correct' | 'wrong' {
    if (state !== this.#state || state.phase !== 'input-sequence' || !isTile(tile)) return 'ignored'
    const now = performance.now()
    if (this.#stopped(state, now) || state.feedback !== null) return 'ignored'

    const { level, matched } = state
    const expected = this.#tile(matched)
    if (tile !== expected) {
      this.#finish(level - 1, { kind: 'wrong', expected, selected: tile, matched }, now)
      return 'wrong'
    }

    if (matched + 1 < sequenceLength(level)) {
      this.#enter({ ...state, matched: matched + 1, feedback: tile, until: now + FEEDBACK_MS }, now)
    } else if (level === LEVELS) {
      this.#finish(level, { kind: 'complete', last: tile }, now)
    } else {
      this.#enter({ phase: 'round-result', level, last: tile, until: now + RESULT_MS }, now)
    }
    return 'correct'
  }

  #tile(position: number): Tile {
    const tile = this.#run?.pattern[position]
    if (!isTile(tile)) throw new RangeError('Invalid pattern position')
    return tile
  }

  #publish(next: MemoryState, wakeAt?: number) {
    window.clearTimeout(this.#timer)
    this.#timer = undefined
    this.#state = next
    if (wakeAt !== undefined) {
      this.#timer = window.setTimeout(() => {
        if (this.#state !== next) return
        if ('seconds' in next) this.#tick(next)
        else if (next.phase === 'game-over') this.#publish({ phase: 'results', result: next.result })
      }, Math.max(1, Math.ceil(wakeAt - performance.now())))
    }
    this.#listeners.forEach((notify) => notify())
  }

  #enter(step: Timed, now: number) {
    if (!this.#run) throw new Error('Missing active run')
    const { deadline } = this.#run
    const seconds = Math.ceil((deadline - now) / 1000)
    // One timer serves the HUD, playback, feedback and the hard session limit.
    const nextSecond = deadline - (seconds - 1) * 1000
    this.#publish({ ...step, seconds }, Math.min(step.until, nextSecond))
  }

  #stopped(state: LiveState, now: number) {
    if (document.hidden) {
      this.interrupt()
      return true
    }
    if (!this.#run) return true
    if (now < this.#run.deadline) return false
    const matched = state.phase === 'input-sequence' ? state.matched : 0
    this.#finish(clearedLevels(state), { kind: 'timeout', matched }, now)
    return true
  }

  #flash(level: number, position: number, now: number) {
    this.#enter({
      phase: 'show-sequence', level, position, active: this.#tile(position), until: now + LIGHT_MS,
    }, now)
  }

  #tick(state: LiveState) {
    const now = performance.now()
    if (this.#stopped(state, now) || !this.#run) return
    if (now < state.until) {
      this.#enter(state, now)
      return
    }

    // Schedule from the actual transition so a delayed callback never skips a cue.
    const { level } = state
    switch (state.phase) {
      case 'countdown':
        if (state.count === 1) this.#flash(level, 0, now)
        else this.#enter({ ...state, count: state.count === 3 ? 2 : 1, until: now + 1000 }, now)
        break
      case 'show-sequence':
        if (state.active !== null) {
          this.#enter({ ...state, active: null, until: now + GAP_MS }, now)
        } else if (state.position + 1 < sequenceLength(level)) {
          this.#flash(level, state.position + 1, now)
        } else {
          this.#enter({ phase: 'input-sequence', level, matched: 0, feedback: null, until: this.#run.deadline }, now)
        }
        break
      case 'input-sequence':
        this.#enter({ ...state, feedback: null, until: this.#run.deadline }, now)
        break
      case 'round-result':
        this.#flash(level + 1, 0, now)
        break
    }
  }

  #finish(cleared: number, ending: MemoryEnding, now: number) {
    if (!this.#run) throw new Error('Missing active run')
    const { session, deadline } = this.#run
    const entry = session.finish(scoreMemory(cleared).total)
    this.#run = undefined
    const elapsedMs = SESSION_MS - Math.max(0, deadline - now)
    const result = {
      cleared, ending, elapsedMs,
      ...completeGame(entry, this.#destination, {
        kind: 'memory-flash', cleared, ending, elapsedMs,
      }, this.#player),
    }
    if (ending.kind === 'timeout') this.#publish({ phase: 'results', result })
    else this.#publish({ phase: 'game-over', result }, Math.min(deadline, now + RESULT_MS))
  }
}
