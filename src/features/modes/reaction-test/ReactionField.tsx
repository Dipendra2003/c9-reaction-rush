import { useLayoutEffect, useRef } from 'react'
import { ArrowRight, EyeOff, Play, RotateCcw } from 'lucide-react'
import { reactionTest } from './index'
import type { ReactionState } from './challenge'
import { milliseconds, outcomeLabel, roundChange } from './presentation'
import { TIMEOUT_MS } from './scoring'

interface FieldProps {
  state: Exclude<ReactionState, { phase: 'finished' }>
  onAdvance: () => void
  onRespond: () => void
  canStart?: boolean
}

type Active = Extract<ReactionState, { phase: 'countdown' | 'waiting' | 'go' }>

function Signal({ state, onRespond }: { state: Active; onRespond: () => void }) {
  const area = useRef<HTMLButtonElement>(null)
  const isCountdown = state.phase === 'countdown'
  const isGo = state.phase === 'go'
  const signal = isCountdown ? state.count : isGo ? 'GO!' : 'Wait…'
  const instruction = isGo ? 'Click, tap or press Space now' : 'Hold until the panel turns green'

  useLayoutEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
      if (event.key !== ' ' && event.key !== 'Enter' && event.code !== 'Space') return
      // Leave navigation, mute and restart controls usable during a round.
      if (event.target instanceof Element && event.target !== area.current && event.target !== document.body) return
      event.preventDefault()
      if (!event.repeat) onRespond()
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  }, [onRespond])

  return (
    <button
      ref={area}
      type="button"
      autoFocus
      aria-label="Reaction area"
      aria-describedby="reaction-cue"
      aria-keyshortcuts="Space Enter"
      aria-disabled={isCountdown}
      className="reaction-field reaction-target"
      data-phase={state.phase}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        event.preventDefault()
        onRespond()
      }}
      onClick={(event) => {
        // Assistive activation. Pointer clicks are already measured on contact.
        if (event.detail === 0) onRespond()
      }}
    >
      <span className="field-rings" aria-hidden="true" />
      <span className="field-content" id="reaction-cue">
        <span className="field-kicker">{isCountdown ? 'Countdown' : isGo ? 'React now' : 'Signal pending'}</span>
        <span className="display field-signal">{signal}</span>
        <span className="field-instruction">{instruction}</span>
      </span>
      {isGo && (
        <span className="reaction-clock" role="timer" aria-label="Time remaining">
          <span>{(Math.ceil(state.remainingMs / 100) / 10).toFixed(1)} s</span>
          <span className="reaction-meter">
            <span style={{ transform: 'scaleX(' + state.remainingMs / TIMEOUT_MS + ')' }} />
          </span>
        </span>
      )}
    </button>
  )
}

export function ReactionField({ state, onAdvance, onRespond, canStart = true }: FieldProps) {
  if (state.phase === 'countdown' || state.phase === 'waiting' || state.phase === 'go') {
    return <Signal state={state} onRespond={onRespond} />
  }

  const result = state.phase === 'result' ? state.result : null
  return (
    <div className="reaction-field" data-phase={result?.kind ?? state.phase}>
      <span className="field-rings" aria-hidden="true" />
      <div className="field-content">
        {result ? (
          <>
            <span className="field-kicker">Round {state.rounds.length} result</span>
            <h2 className="display field-heading">
              {result.kind === 'valid' ? milliseconds(result.timeMs) : outcomeLabel(result)}
            </h2>
            <p className="field-instruction">
              {result.kind === 'false-start' ? (
                <>Too early. 0 points earned · <strong>{roundChange(result)} penalty</strong></>
              ) : result.kind === 'missed' ? (
                <>Time expired · <strong>0 points</strong></>
              ) : (
                <strong>{roundChange(result)} points</strong>
              )}
            </p>
            <button className="reaction-action action" autoFocus onClick={onAdvance}>
              Next round <ArrowRight aria-hidden="true" size={19} />
            </button>
          </>
        ) : state.phase === 'interrupted' ? (
          <>
            <EyeOff size={36} aria-hidden="true" />
            <h2 className="display field-heading">Round paused</h2>
            <p className="field-instruction">Tab hidden. Restart this round without a penalty.</p>
            <button className="reaction-action action" autoFocus onClick={onAdvance}>
              <RotateCcw aria-hidden="true" size={18} /> Restart round
            </button>
          </>
        ) : (
          <>
            <img className="ready-bolt" src={reactionTest.artwork} alt="" />
            <h2 className="display field-heading">Ready?</h2>
            <p className="field-instruction">Wait for green, then click, tap or press <kbd>Space</kbd>.</p>
            <button className="reaction-action action" autoFocus disabled={!canStart} onClick={onAdvance}>
              <Play aria-hidden="true" fill="currentColor" size={18} /> Start challenge
            </button>
          </>
        )}
      </div>
    </div>
  )
}
