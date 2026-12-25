import { useState } from 'react'
import { Trophy } from 'lucide-react'
import { modeIds, type RankingId } from '../../game/engine'
import { eventRoute, historicalResultHref } from '../../app/navigation'
import { modes } from '../modes/catalog'
import { readLeaderboard } from './leaderboard'
import { eventLeaderboard } from './eventLeaderboard'

const rankings = ['event-challenge', ...modeIds] as const

function nameOf(mode: RankingId) {
  return mode === 'event-challenge' ? eventRoute.label : modes[mode].name
}

export function LeaderboardPage({ initialMode }: { initialMode: RankingId }) {
  const [individual] = useState(readLeaderboard)
  const [events] = useState(eventLeaderboard.read)
  const [mode, setMode] = useState<RankingId>(initialMode)
  const isEvent = mode === 'event-challenge'
  const { value, error } = isEvent ? events : individual
  const scores = value.filter((score) => score.mode === mode)

  return (
    <section className="shell subpage">
      <h1 className="display">Leaderboard</h1>
      <p className="text-muted mt-4">Your best runs on this device, ranked by points.</p>
      <div role="group" aria-label="Game mode" className="filters mt-8 flex gap-1">
        {rankings.map((id) => (
          <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
            {nameOf(id)}
          </button>
        ))}
      </div>
      <div className="panel mt-5 text-center" aria-live="polite">
        {error ? (
          <p className="px-4 py-14">{
            error === 'invalid'
              ? 'The saved scores could not be read. The original data has been kept.'
              : 'Local storage is unavailable. Allow site storage to view saved scores.'
          }</p>
        ) : scores.length === 0 ? (
          <div className="px-4 py-14">
            <Trophy aria-hidden="true" size={42} className="text-accent mx-auto mb-5" />
            <h2 className="display mx-auto text-3xl">No scores yet</h2>
            <p className="text-muted mt-3 text-sm">Completed {nameOf(mode)} runs will appear here.</p>
          </div>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">{nameOf(mode)} results</caption>
            <thead>
              <tr><th>Rank</th><th>Player</th><th>Date</th><th>Points</th></tr>
            </thead>
            <tbody>
              {scores.map((score, index) => (
                <tr key={score.id}>
                  <td>{index + 1}</td>
                  <td className="ranking-player"><bdi>{score.player ?? '—'}</bdi></td>
                  <td>{new Date(score.completedAt).toLocaleDateString()}</td>
                  <td>
                    <a
                      className="leaderboard-result-link"
                      href={historicalResultHref(score.mode, score.id)}
                      aria-label={`View ${score.points.toLocaleString()} point ${nameOf(score.mode)} result`}
                    >
                      {score.points.toLocaleString()}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
