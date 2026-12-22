import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { Check, X } from 'lucide-react'
import type { Playing, PrecisionState, TapInput } from './challenge'
import { PrecisionStats } from './PrecisionStats'
import { slotAt, STAGES, TARGET_COUNT, type Target } from './rules'
import { scorePrecision } from './scoring'

interface FieldProps {
  state: Extract<PrecisionState, { phase: 'countdown' }> | Playing
  stats: ReturnType<typeof scorePrecision>
  onInput: (target: Target, input: TapInput) => void
}

export function PrecisionField({ state, stats, onInput }: FieldProps) {
  const field = useRef<HTMLDivElement>(null)
  const target = state.phase === 'playing' ? state.target : null
  const outcomes = state.phase === 'playing' ? state.outcomes : []
  const slot = slotAt(target?.index ?? 0)
  const resolved = target && outcomes[target.index]
  const last = outcomes.at(-1)
  const gained = stats.total - scorePrecision(outcomes.slice(0, -1)).total
  const feedback = last === 'hit' ? 'Hit +' + gained : last === 'expired' ? 'Expired' : 'Miss'

  // Retry can start a new countdown without remounting this component.
  const newRun = state.phase === 'countdown' && state.count === 3 ? state : null
  useLayoutEffect(() => {
    if (newRun) field.current?.focus()
  }, [newRun])

  function contact(event: PointerEvent<HTMLDivElement>) {
    if (!target || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    // Only the round button receives pointer events inside the field.
    onInput(target, { kind: event.target instanceof HTMLButtonElement ? 'target' : 'outside' })
  }

  return (
    <>
      <div
        ref={field}
        role="group"
        aria-label="Precision play area"
        aria-keyshortcuts="1 2 3 4 5 6 7 8 9"
        aria-describedby="tap-instructions"
        tabIndex={0}
        className="tap-range tap-field"
        data-playing={!!target}
        onPointerDown={contact}
        onKeyDown={(event) => {
          if (!target || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
            event.nativeEvent.isComposing) return
          const activate = event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter')
          if (!activate && !/^[1-9]$/.test(event.key)) return
          event.preventDefault()
          event.currentTarget.focus({ preventScroll: true })
          onInput(target, activate ? { kind: 'target' } : { kind: 'key', digit: event.key })
        }}
      >
        <span className="sr-only" id="tap-instructions">Tap the target or press its number from 1 to 9.</span>
        <span className="sr-only" aria-live="assertive" aria-atomic="true">
          {state.phase === 'countdown' ? state.count : resolved ? feedback : 'Target ' + state.target.digit}
        </span>
        {state.phase === 'countdown' ? (
          <div className="tap-countdown" aria-hidden="true">
            <span className="tap-label">Get ready</span>
            <strong className="display">{state.count}</strong>
            <span>Tap the circle or press its number</span>
          </div>
        ) : (
          <div className="tap-bounds" style={{ inset: slot.diameter / 2 + 14 }}>
            <div
              className="tap-position"
              style={{
                left: state.target.x + '%', top: state.target.y + '%',
                width: slot.diameter, height: slot.diameter,
              }}
            >
              {resolved ? (
                <span className="tap-impact" data-mark={resolved} aria-hidden="true">
                  {resolved === 'hit' ? <Check /> : <X />}
                </span>
              ) : (
                <button
                  type="button"
                  className="tap-target"
                  aria-label={'Target ' + state.target.digit}
                  onClick={(event) => {
                    // Pointer input was measured on contact. Keep assistive activation.
                    if (event.detail !== 0) return
                    field.current?.focus({ preventScroll: true })
                    onInput(state.target, { kind: 'target' })
                  }}
                >
                  {state.target.digit}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="tap-progress">
        <span>Stage {slot.stage} / {STAGES.length}</span>
        <div className="tap-track" aria-hidden="true">
          {Array.from({ length: TARGET_COUNT }, (_, index) => (
            <i key={index} data-mark={outcomes[index]} data-active={index === target?.index} />
          ))}
        </div>
        <strong data-mark={last}>{last ? feedback : 'Aim for 1–9'}</strong>
      </div>
      <PrecisionStats stats={stats} />
    </>
  )
}
