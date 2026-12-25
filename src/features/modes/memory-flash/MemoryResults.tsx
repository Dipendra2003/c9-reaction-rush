import { ArrowLeft, ArrowUpRight, CheckCircle2, RotateCcw, TriangleAlert } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { memoryScoresHref } from '../../../app/navigation'
import type { MemoryResult } from './challenge'
import { clock, outcome } from './presentation'
import { LEVELS } from './rules'
import { levelPoints, MAX_SCORE, scoreMemory } from './scoring'

interface ResultsProps {
  result: MemoryResult
  onRetry?: () => void
  readOnly?: boolean
}

export function MemoryResults({ result, onRetry, readOnly = false }: ResultsProps) {
  const summary = useRef<HTMLElement>(null)
  const { cleared, ending, elapsedMs, saved } = result
  const { title, detail } = outcome(result)
  const { total, grade, longest, recalled } = scoreMemory(cleared)
  const correct = recalled + (ending.kind === 'complete' ? 0 : ending.matched)

  // Start at the outcome so a short viewport keeps the explanation in view.
  useLayoutEffect(() => { summary.current?.focus() }, [])

  return (
    <>
      <section
        ref={summary}
        tabIndex={-1}
        className="flash-summary panel"
        aria-label="Final results"
        aria-describedby="flash-outcome"
      >
        <div id="flash-outcome" className="flash-outcome" data-ending={ending.kind}>
          <h2 className="display">{title}</h2>
          <p>{detail}</p>
        </div>
        <div className="flash-metrics">
          <div className="flash-total">
            <div>
              <h3 className="flash-kicker">Total score</h3>
              <p className="display">{total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span></p>
            </div>
            <div className="flash-grade">
              <span className="flash-kicker">Grade</span>
              <strong className="display">{grade}</strong>
            </div>
          </div>
          <dl>
            <div><dt>Levels cleared</dt><dd>{cleared} / {LEVELS}</dd></div>
            <div><dt>Longest clear</dt><dd>{longest} tiles</dd></div>
            <div><dt>Correct taps</dt><dd>{correct}</dd></div>
            <div><dt>Time used</dt><dd>{clock(Math.ceil(elapsedMs / 1000))}</dd></div>
          </dl>
        </div>
      </section>
      <ol aria-label="Level breakdown" className="flash-breakdown">
        {Array.from({ length: LEVELS }, (_, i) => {
          const failed = i === cleared
          return (
            <li key={i} data-status={i < cleared ? 'clear' : failed ? ending.kind : undefined}>
              <span><span className="sr-only">Level </span>{String(i + 1).padStart(2, '0')}</span>
              <strong>{i < cleared ? '+' + levelPoints(i + 1) : failed ? ending.kind === 'wrong' ? 'Miss' : 'Time' : '—'}</strong>
            </li>
          )
        })}
      </ol>
      <div className="flash-footer">
        {readOnly ? (
          <p>Historical result · Read-only</p>
        ) : saved ? (
          <a href={memoryScoresHref}>
            <CheckCircle2 aria-hidden="true" size={18} /> Saved to local leaderboard
            <ArrowUpRight aria-hidden="true" size={16} />
          </a>
        ) : (
          <p role="alert"><TriangleAlert aria-hidden="true" size={18} /> Score could not be saved on this device.</p>
        )}
        {readOnly ? (
          <a href={memoryScoresHref} className="flash-action"><ArrowLeft aria-hidden="true" size={17} /> Back to leaderboard</a>
        ) : (
          <div>
            <button className="flash-action action" onClick={onRetry}>
              <RotateCcw aria-hidden="true" size={17} /> Retry challenge
            </button>
            <a href="#/" className="flash-action"><ArrowLeft aria-hidden="true" size={17} /> Return to arcade</a>
          </div>
        )}
      </div>
    </>
  )
}
