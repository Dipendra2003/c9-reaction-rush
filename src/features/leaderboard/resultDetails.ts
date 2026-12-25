import { isScoreEntry, type ScoreEntry } from '../../game/scoring'
import { playerName } from '../event/player'
import type { MemoryEnding } from '../modes/memory-flash/challenge'
import { LEVELS, SESSION_MS, isTile, sequenceLength } from '../modes/memory-flash/rules'
import { scoreMemory } from '../modes/memory-flash/scoring'
import { scorePrecision, type TapOutcome } from '../modes/precision-tap/scoring'
import { TARGET_COUNT } from '../modes/precision-tap/rules'
import { ROUND_COUNT, TIMEOUT_MS, summarize, type ReactionRound } from '../modes/reaction-test/scoring'

export type ResultDetails =
  | Readonly<{ kind: 'reaction-test'; rounds: readonly ReactionRound[] }>
  | Readonly<{ kind: 'precision-tap'; outcomes: readonly TapOutcome[] }>
  | Readonly<{ kind: 'memory-flash'; cleared: number; ending: MemoryEnding; elapsedMs: number }>

export type HistoricalScoreEntry = ScoreEntry & Readonly<{ player?: string; details?: ResultDetails }>

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isReactionRound(value: unknown): value is ReactionRound {
  if (!isObject(value)) return false
  if (value.kind === 'false-start' || value.kind === 'missed') return true
  return value.kind === 'valid' && typeof value.timeMs === 'number' &&
    Number.isFinite(value.timeMs) && value.timeMs > 0 && value.timeMs < TIMEOUT_MS
}

function reactionDetails(value: unknown, points: number): value is Extract<ResultDetails, { kind: 'reaction-test' }> {
  if (!isObject(value) || value.kind !== 'reaction-test' || !Array.isArray(value.rounds) ||
    value.rounds.length !== ROUND_COUNT || !value.rounds.every(isReactionRound)) return false
  return summarize(value.rounds).total === points
}

function precisionDetails(value: unknown, points: number): value is Extract<ResultDetails, { kind: 'precision-tap' }> {
  if (!isObject(value) || value.kind !== 'precision-tap' || !Array.isArray(value.outcomes) ||
    value.outcomes.length !== TARGET_COUNT ||
    !value.outcomes.every((outcome) => outcome === 'hit' || outcome === 'miss' || outcome === 'expired')) return false
  return scorePrecision(value.outcomes).total === points
}

function isMemoryEnding(value: unknown, cleared: number): value is MemoryEnding {
  if (!isObject(value)) return false
  if (value.kind === 'complete') return cleared === LEVELS && isTile(value.last)
  if (!Number.isInteger(cleared) || cleared < 0 || cleared >= LEVELS) return false
  if (value.kind === 'wrong') {
    return isTile(value.expected) && isTile(value.selected) && value.expected !== value.selected &&
      typeof value.matched === 'number' && Number.isInteger(value.matched) &&
      value.matched >= 0 && value.matched < sequenceLength(cleared + 1)
  }
  return value.kind === 'timeout' && typeof value.matched === 'number' && Number.isInteger(value.matched) &&
    value.matched >= 0 && value.matched < sequenceLength(cleared + 1)
}

function memoryDetails(value: unknown, points: number): value is Extract<ResultDetails, { kind: 'memory-flash' }> {
  if (!isObject(value) || value.kind !== 'memory-flash' || typeof value.cleared !== 'number' ||
    !Number.isInteger(value.cleared) ||
    value.cleared < 0 || value.cleared > LEVELS || !isMemoryEnding(value.ending, value.cleared) ||
    typeof value.elapsedMs !== 'number' || !Number.isFinite(value.elapsedMs) ||
    value.elapsedMs < 0 || value.elapsedMs > SESSION_MS) return false
  return scoreMemory(value.cleared).total === points
}

/** Old score rows remain valid; present snapshots must be complete and score-consistent. */
export function isHistoricalScoreEntry(value: unknown): value is HistoricalScoreEntry {
  if (!isScoreEntry(value)) return false
  if ('player' in value && (typeof value.player !== 'string' || playerName(value.player) !== value.player)) return false
  if (!('details' in value)) return true
  switch (value.mode) {
    case 'reaction-test': return reactionDetails(value.details, value.points)
    case 'precision-tap': return precisionDetails(value.details, value.points)
    case 'memory-flash': return memoryDetails(value.details, value.points)
  }
}

export function hasResultDetails(entry: HistoricalScoreEntry): entry is HistoricalScoreEntry & { details: ResultDetails } {
  return 'details' in entry
}