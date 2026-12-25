import { ArrowLeft, ArrowUpRight, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react'
import { milliseconds, outcomeLabel, roundChange } from './presentation'
import { MAX_SCORE, summarize, type ReactionRound } from './scoring'

interface ResultsProps {
  rounds: readonly ReactionRound[]
  saved: boolean
  onRetry?: () => void
  readOnly?: boolean
}

export function ReactionResults({ rounds, saved, onRetry, readOnly = false }: ResultsProps) {
  const stats = summarize(rounds)
  return (
    <div className="reaction-results">
      <div className="results-grid">
        <section className="result-score panel" aria-label="Final results">
          <div className="result-hero">
            <div>
              <h2 className="field-kicker">Total score</h2>
              <p className="display result-total">
                {stats.total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span>
              </p>
            </div>
            <p className="grade-badge">
              <span>Grade</span>
              <strong className="display">{stats.grade}</strong>
            </p>
          </div>
          <dl className="result-timing">
            <div><dt>Average time</dt><dd>{milliseconds(stats.averageMs)}</dd></div>
            <div><dt>Best time</dt><dd>{milliseconds(stats.bestMs)}</dd></div>
          </dl>
          <dl className="result-counts">
            <div><dt>Valid reactions</dt><dd>{stats.valid}</dd></div>
            <div><dt>False starts</dt><dd>{stats.falseStarts}</dd></div>
            <div><dt>Missed</dt><dd>{stats.missed}</dd></div>
          </dl>
          {!stats.valid && <p className="text-muted mt-3 text-sm">No valid reactions to average.</p>}
        </section>
        <section className="result-breakdown panel">
          <h2 className="display">Round breakdown</h2>
          <table>
            <caption className="sr-only">Reaction time and score for each round</caption>
            <thead>
              <tr><th>Round</th><th>Result</th><th>Time</th><th>Points</th></tr>
            </thead>
            <tbody>
              {rounds.map((round, index) => (
                <tr key={index} data-outcome={round.kind}>
                  <th scope="row">{index + 1}</th>
                  <td>{outcomeLabel(round)}</td>
                  <td>{round.kind === 'valid' ? milliseconds(round.timeMs) : '—'}</td>
                  <td>{roundChange(round)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <div className="result-footer">
        {readOnly ? (
          <p className="save-status">Historical result · Read-only</p>
        ) : saved ? (
          <a className="save-status" href="#/leaderboard">
            <CheckCircle2 size={18} aria-hidden="true" /> Saved to local leaderboard
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        ) : (
          <p className="save-status" role="alert">
            <TriangleAlert size={18} aria-hidden="true" /> Score could not be saved on this device.
          </p>
        )}
        <div className="result-actions">
          {readOnly ? (
            <a href="#/leaderboard" className="reaction-action secondary">
              <ArrowLeft size={17} aria-hidden="true" /> Back to leaderboard
            </a>
          ) : (
            <>
              <button className="reaction-action action" onClick={onRetry}>
                <RotateCcw size={17} aria-hidden="true" /> Retry challenge
              </button>
              <a href="#/" className="reaction-action secondary">
                <ArrowLeft size={17} aria-hidden="true" /> Back to arcade
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
