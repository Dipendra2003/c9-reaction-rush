import { Check, X } from 'lucide-react'
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import type { MemoryState } from './challenge'
import { outcome } from './presentation'
import { LEVELS, sequenceLength, TILES, type Tile } from './rules'
import { levelPoints } from './scoring'

type BoardState = Extract<MemoryState, { phase: 'countdown' | 'show-sequence' | 'input-sequence' | 'round-result' | 'game-over' }>

interface BoardProps {
  state: BoardState
  onSelect: (tile: number) => void
}

function cueFor(state: BoardState, length: number) {
  switch (state.phase) {
    case 'countdown':
      return { title: 'Get ready', detail: 'Watch the first three tiles.', progress: 0, spoken: String(state.count) }
    case 'show-sequence':
      return {
        title: 'Watch', detail: 'Remember the order. Wait for your turn.',
        progress: state.position + 1, spoken: state.active ? 'Tile ' + state.active : '',
      }
    case 'input-sequence':
      return {
        title: 'Your turn', detail: 'Tap the tiles in order or press 1–9.', progress: state.matched,
        spoken: state.matched ? 'Correct. ' + state.matched + ' of ' + length : 'Your turn. Repeat the pattern.',
      }
    case 'round-result':
      return {
        title: 'Level clear', detail: `+${levelPoints(state.level)} points. Watch for ${length + 1} tiles next.`,
        progress: length, spoken: 'Level cleared. Watch the next pattern.',
      }
    case 'game-over': {
      const { ending } = state.result
      const { title, detail } = outcome(state.result)
      return { title, detail, progress: ending.kind === 'complete' ? length : ending.matched, spoken: title + '. ' + detail }
    }
  }
}

function tileMark(state: BoardState, tile: Tile) {
  switch (state.phase) {
    case 'countdown': return undefined
    case 'show-sequence': return state.active === tile ? 'lit' : undefined
    case 'input-sequence': return state.feedback === tile ? 'correct' : undefined
    case 'round-result': return state.last === tile ? 'correct' : undefined
    case 'game-over': {
      const { ending } = state.result
      if (ending.kind === 'complete' && ending.last === tile) return 'correct'
      if (ending.kind === 'wrong' && ending.selected === tile) return 'wrong'
      if (ending.kind === 'wrong' && ending.expected === tile) return 'expected'
      return undefined
    }
  }
}

export function MemoryBoard({ state, onSelect }: BoardProps) {
  const grid = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const level = state.phase === 'game-over' ? Math.min(LEVELS, state.result.cleared + 1) : state.level
  const length = sequenceLength(level)
  const cue = cueFor(state, length)
  const input = state.phase === 'input-sequence'
  const enabled = input && state.feedback === null
  const newRun = state.phase === 'countdown' && state.count === 3 ? state : null

  useLayoutEffect(() => {
    if (newRun) grid.current?.focus()
  }, [newRun])

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const current = event.target instanceof HTMLButtonElement ? buttons.current.indexOf(event.target) : -1
    const activate = event.key === 'Enter' || event.key === ' '
    if (activate || /^[1-9]$/.test(event.key)) {
      event.preventDefault()
      if (enabled && !event.repeat && (!activate || current >= 0)) {
        onSelect(activate ? current + 1 : Number(event.key))
      }
      return
    }
    if (!input) return
    const moves: Record<string, number> = { ArrowUp: -3, ArrowDown: 3, ArrowLeft: -1, ArrowRight: 1 }
    const move = moves[event.key]
    if (move === undefined) return
    event.preventDefault()
    const next = current < 0 ? 0 : (current + move + TILES.length) % TILES.length
    buttons.current[next]?.focus({ preventScroll: true })
  }

  return (
    <div
      className="flash-arena flash-live"
      data-stage={state.phase}
      data-ending={state.phase === 'game-over' ? state.result.ending.kind : undefined}
    >
      <div
        ref={grid}
        className="flash-grid"
        role="group"
        aria-label="Memory tiles"
        aria-keyshortcuts="1 2 3 4 5 6 7 8 9"
        aria-describedby="flash-hint"
        tabIndex={0}
        onKeyDown={handleKey}
      >
        {TILES.map((tile, index) => {
          const mark = tileMark(state, tile)
          return (
            <button
              key={tile}
              type="button"
              ref={(node) => { buttons.current[index] = node }}
              className="flash-tile"
              data-mark={mark}
              aria-label={'Tile ' + tile}
              aria-disabled={!enabled}
              tabIndex={input ? 0 : -1}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return
                event.preventDefault()
                if (!enabled) return
                grid.current?.focus({ preventScroll: true })
                onSelect(tile)
              }}
              onClick={(event) => {
                // Pointer presses are handled on contact. Keep assistive activation.
                if (enabled && event.detail === 0) onSelect(tile)
              }}
            >
              {tile}
              {mark === 'correct' && <Check aria-hidden="true" />}
              {mark === 'wrong' && <X aria-hidden="true" />}
            </button>
          )
        })}
        {state.phase === 'countdown' && (
          <span className="flash-countdown" aria-hidden="true"><strong className="display">{state.count}</strong></span>
        )}
      </div>
      <div className="flash-guide">
        <p className="flash-kicker">
          <span className="slashes" aria-hidden="true" /> Level {level} / {LEVELS}
        </p>
        <h2 className="display">{cue.title}</h2>
        <p id="flash-hint">{cue.detail}</p>
        <p className="sr-only" aria-live="assertive" aria-atomic="true">{cue.spoken}</p>
        <div className="flash-progress">
          <div>
            <span>{state.phase === 'show-sequence' || state.phase === 'countdown' ? 'Sequence' : 'Matched'}</span>
            <strong>{cue.progress} / {length}</strong>
          </div>
          <div className="flash-steps" aria-hidden="true">
            {Array.from({ length }, (_, i) => <i key={i} data-filled={i < cue.progress} />)}
          </div>
        </div>
      </div>
    </div>
  )
}
