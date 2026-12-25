import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock3, RotateCcw, TriangleAlert, Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import { eventScoresHref } from '../../app/navigation'
import type { ModeId } from '../../game/engine'
import { modes } from '../modes/catalog'
import { clock, outcome } from '../modes/memory-flash/presentation'
import { LEVELS } from '../modes/memory-flash/rules'
import { scoreMemory } from '../modes/memory-flash/scoring'
import { milliseconds } from '../modes/reaction-test/presentation'
import { ROUND_COUNT } from '../modes/reaction-test/scoring'
import type { EventReport } from './challenge'
import { EVENT_MAX, GAME_WEIGHT } from './scoring'

type BreakdownProps = {
  mode: ModeId
  score: { total: number; grade: string }
  children: ReactNode
}

function Breakdown({ mode, score, children }: BreakdownProps) {
  return (
    <section className="event-card panel" data-leg={mode} aria-label={modes[mode].name}>
      <img src={modes[mode].artwork} alt="" />
      <h2 className="display">{modes[mode].name}</h2>
      <div className="event-points">
        <strong>{score.total.toLocaleString('en-US')} <span>/ {GAME_WEIGHT.toLocaleString('en-US')}</span></strong>
        <span>Grade {score.grade}</span>
      </div>
      <dl>{children}</dl>
    </section>
  )
}

function tipFor({ reaction, precision, memory, score }: EventReport) {
  if (score.total === EVENT_MAX) return 'Perfect run. You earned every point in all three games.'
  const lowest = Math.min(reaction.total, precision.total, memory.entry.points)
  if (lowest === reaction.total) {
    return reaction.falseStarts
      ? 'Wait through amber. Each early press costs 100 points.'
      : 'Focus on the color change and press as soon as the panel turns green.'
  }
  if (lowest === precision.total) return 'Aim for five hits in a row to earn a 100-point streak bonus.'
  return 'Try saying the tile numbers in groups of three as they light up.'
}

export function EventResults({
  report, onReplay, readOnly = false,
}: { report: EventReport; onReplay?: () => void; readOnly?: boolean }) {
  const { entry, reaction, precision, memory, score, elapsedMs, saved } = report
  const recall = scoreMemory(memory.cleared)
  const { title, detail } = outcome(memory)
  return (
    <section className="shell event-results" aria-label="Combined results">
      <div className="event-finish">
        <h1 className="display" tabIndex={-1}>Event <span>results</span></h1>
        <p>
          <CheckCircle2 size={18} aria-hidden="true" /> 3 of 3 complete
          <Clock3 size={17} aria-hidden="true" /> <span><span className="sr-only">Elapsed time </span>{clock(Math.ceil(elapsedMs / 1000))}</span>
        </p>
      </div>
      <div className="event-summary panel">
        <div className="event-total">
          <p><Trophy size={18} aria-hidden="true" /> <bdi>{entry.player}</bdi> · Combined score</p>
          <strong className="display">
            {score.total.toLocaleString('en-US')} <span>/ {EVENT_MAX.toLocaleString('en-US')}</span>
          </strong>
        </div>
        <div className="event-grade">
          <span>Grade</span>
          <strong className="display">{score.grade}</strong>
        </div>
        <div className="event-tip">
          <h2 className="display">{score.label}</h2>
          <p>{tipFor(report)}</p>
        </div>
      </div>
      <div className="event-breakdown">
        <Breakdown mode="reaction-test" score={reaction}>
          <div><dt>Valid reactions</dt><dd>{reaction.valid} / {ROUND_COUNT}</dd></div>
          <div><dt>Average time</dt><dd>{milliseconds(reaction.averageMs)}</dd></div>
          <div><dt>Best time</dt><dd>{milliseconds(reaction.bestMs)}</dd></div>
          <div><dt>False starts / missed</dt><dd>{reaction.falseStarts} / {reaction.missed}</dd></div>
        </Breakdown>
        <Breakdown mode="precision-tap" score={precision}>
          <div><dt>Hits</dt><dd>{precision.hits}</dd></div>
          <div><dt>Misses</dt><dd>{precision.misses}</dd></div>
          <div><dt>Accuracy</dt><dd>{precision.accuracy}%</dd></div>
          <div><dt>Best streak</dt><dd>{precision.bestStreak}</dd></div>
        </Breakdown>
        <Breakdown mode="memory-flash" score={recall}>
          <div><dt>Levels cleared</dt><dd>{memory.cleared} / {LEVELS}</dd></div>
          <div><dt>Longest clear</dt><dd>{recall.longest} tiles</dd></div>
          <div><dt>Correct taps</dt><dd>{recall.recalled + (memory.ending.kind === 'complete' ? 0 : memory.ending.matched)}</dd></div>
          <div><dt>Finish</dt><dd title={detail}>{title}</dd></div>
        </Breakdown>
      </div>
      <div className="event-footer">
        {readOnly ? (
          <p>Historical result · Read-only</p>
        ) : saved ? (
          <a href={eventScoresHref}>
            <CheckCircle2 size={18} aria-hidden="true" /> Saved to local event leaderboard
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        ) : (
          <p role="alert"><TriangleAlert size={18} aria-hidden="true" /> Event score could not be saved on this device.</p>
        )}
        {readOnly ? (
          <a className="event-action secondary" href={eventScoresHref}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to leaderboard
          </a>
        ) : (
          <div>
            <button className="event-action action" onClick={onReplay}>
              <RotateCcw size={18} aria-hidden="true" /> Play Again
            </button>
            <a className="event-action secondary" href="#/">
              <ArrowLeft size={17} aria-hidden="true" /> Return to Arcade
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
