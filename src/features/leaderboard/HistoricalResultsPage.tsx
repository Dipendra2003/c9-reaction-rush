import { useMemo } from 'react'
import { leaderboardHref } from '../../app/navigation'
import type { RankingId } from '../../game/engine'
import { scoreEvent } from '../event/scoring'
import { EventResults } from '../event/EventResults'
import type { EventReport } from '../event/challenge'
import { MemoryResults } from '../modes/memory-flash/MemoryResults'
import type { MemoryResult } from '../modes/memory-flash/challenge'
import { scorePrecision } from '../modes/precision-tap/scoring'
import { PrecisionResults } from '../modes/precision-tap/PrecisionResults'
import { summarize } from '../modes/reaction-test/scoring'
import { ReactionResults } from '../modes/reaction-test/ReactionResults'
import { eventLeaderboard } from './eventLeaderboard'
import { hasResultDetails } from './resultDetails'
import { readLeaderboard } from './leaderboard'
import '../event/event.css'
import '../modes/memory-flash/memory.css'
import '../modes/precision-tap/precision.css'
import '../modes/reaction-test/reaction.css'

export default function HistoricalResultsPage({ mode, attemptId }: { mode: RankingId; attemptId: string }) {
  const records = useMemo(
    () => mode === 'event-challenge' ? eventLeaderboard.read() : readLeaderboard(),
    [mode],
  )
  const entry = records.value.find((record) => record.mode === mode && record.id === attemptId)

  if (records.error || !entry) return <Unavailable mode={mode} />

  if (entry.mode === 'event-challenge') {
    const reaction = entry.games.find((game) => game.mode === 'reaction-test')
    const precision = entry.games.find((game) => game.mode === 'precision-tap')
    const memory = entry.games.find((game) => game.mode === 'memory-flash')
    if (
      !entry.details || entry.details.kind !== 'event-challenge' ||
      reaction?.details?.kind !== 'reaction-test' ||
      precision?.details?.kind !== 'precision-tap' ||
      memory?.details?.kind !== 'memory-flash'
    ) return <Unavailable mode={mode} />

    const memoryResult: MemoryResult = {
      entry: memory,
      saved: false,
      cleared: memory.details.cleared,
      ending: memory.details.ending,
      elapsedMs: memory.details.elapsedMs,
    }
    const report: EventReport = {
      entry,
      score: scoreEvent(entry.games),
      elapsedMs: entry.details.elapsedMs,
      reaction: summarize(reaction.details.rounds),
      precision: scorePrecision(precision.details.outcomes),
      memory: memoryResult,
      saved: false,
    }
    return <EventResults report={report} readOnly />
  }

  if (!hasResultDetails(entry)) return <Unavailable mode={mode} />

  switch (mode) {
    case 'reaction-test':
      if (entry.details.kind !== 'reaction-test') return <Unavailable mode={mode} />
      return (
        <section className="reaction-page shell" aria-labelledby="historical-heading">
          <div className="reaction-header">
            <h1 id="historical-heading" className="display">Reaction <span className="text-accent">Test</span> result</h1>
          </div>
          <ReactionResults rounds={entry.details.rounds} saved={false} readOnly />
        </section>
      )
    case 'precision-tap':
      if (entry.details.kind !== 'precision-tap') return <Unavailable mode={mode} />
      return (
        <section className="shell precision-page" aria-labelledby="historical-heading">
          <div className="tap-header">
            <h1 id="historical-heading" className="display">Precision <span>Tap</span> result</h1>
          </div>
          <PrecisionResults
            outcomes={entry.details.outcomes}
            stats={scorePrecision(entry.details.outcomes)}
            saved={false}
            readOnly
          />
        </section>
      )
    case 'memory-flash':
      if (entry.details.kind !== 'memory-flash') return <Unavailable mode={mode} />
      return (
        <section className="shell memory-page" aria-labelledby="historical-heading">
          <div className="flash-header">
            <h1 id="historical-heading" className="display">Memory <span>Flash</span> result</h1>
          </div>
          <MemoryResults
            result={{
              entry,
              saved: false,
              cleared: entry.details.cleared,
              ending: entry.details.ending,
              elapsedMs: entry.details.elapsedMs,
            }}
            readOnly
          />
        </section>
      )
    case 'event-challenge':
      return <Unavailable mode={mode} />
  }
}

function Unavailable({ mode }: { mode: RankingId }) {
  return (
    <section className="shell subpage">
      <h1 className="display">Saved result</h1>
      <p className="mt-4" role="status">Details unavailable for this run.</p>
      <a className="action mt-6 inline-flex" href={leaderboardHref(mode)}>Back to leaderboard</a>
    </section>
  )
}