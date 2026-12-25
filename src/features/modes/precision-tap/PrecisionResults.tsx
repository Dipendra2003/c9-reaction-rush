import { ArrowLeft, ArrowUpRight, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react'
import { precisionScoresHref } from '../../../app/navigation'
import { PrecisionStats } from './PrecisionStats'
import { slotAt, STAGES } from './rules'
import { MAX_SCORE, type scorePrecision, type TapOutcome } from './scoring'

interface ResultsProps {
  outcomes: readonly TapOutcome[]
  saved: boolean
  stats: ReturnType<typeof scorePrecision>
  onPlayAgain?: () => void
  readOnly?: boolean
}

export function PrecisionResults({ outcomes, saved, stats, onPlayAgain, readOnly = false }: ResultsProps) {
  return (
    <>
      <div className="tap-results">
        <section className="panel tap-summary" aria-label="Final results">
          <div className="tap-total" role="status">
            <div>
              <h2 className="tap-label">Total score</h2>
              <p className="display">
                {stats.total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span>
              </p>
            </div>
            <div className="tap-grade">
              <span className="tap-label">Grade</span>
              <strong className="display">{stats.grade}</strong>
            </div>
          </div>
          <PrecisionStats stats={stats} final />
        </section>
        <section className="panel tap-breakdown" aria-labelledby="tap-breakdown">
          <h2 className="display" id="tap-breakdown">Stage breakdown</h2>
          {STAGES.map(({ count }, index) => {
            const stage = outcomes.filter((_, i) => slotAt(i).stage === index + 1)
            const hits = stage.filter((mark) => mark === 'hit').length
            return (
              <div key={index}>
                <p>Stage {index + 1} <strong>{hits} / {count} hits</strong></p>
                <div className="tap-track" aria-hidden="true">
                  {stage.map((mark, i) => <i key={i} data-mark={mark} />)}
                </div>
              </div>
            )
          })}
          <p className="tap-miss-counts">
            <span>Off target <strong>{stats.misses - stats.expired}</strong></span>
            <span>Expired <strong>{stats.expired}</strong></span>
          </p>
        </section>
      </div>
      <div className="tap-footer">
        {readOnly ? (
          <p>Historical result · Read-only</p>
        ) : saved ? (
          <a href={precisionScoresHref}>
            <CheckCircle2 size={18} aria-hidden="true" /> Saved to local leaderboard
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        ) : (
          <p role="alert"><TriangleAlert size={18} aria-hidden="true" /> Score could not be saved on this device.</p>
        )}
        {readOnly ? (
          <a href={precisionScoresHref} className="tap-action"><ArrowLeft size={17} aria-hidden="true" /> Back to leaderboard</a>
        ) : (
          <div>
            <button className="action tap-action" autoFocus onClick={onPlayAgain}>
              <RotateCcw size={17} aria-hidden="true" /> Play again
            </button>
            <a href="#/" className="tap-action"><ArrowLeft size={17} aria-hidden="true" /> Return to arcade</a>
          </div>
        )}
      </div>
    </>
  )
}
