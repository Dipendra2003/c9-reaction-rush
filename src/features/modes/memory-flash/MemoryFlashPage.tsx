import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, CircleHelp, Clock3, EyeOff, Play, RotateCcw } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { PlayerNameField } from '../../../components/PlayerNameField'
import { assignPlayerName, playerName as validatePlayerName } from '../../event/player'
import { clearedLevels, MemoryChallenge } from './challenge'
import { memoryFlash } from './index'
import { MemoryBoard } from './MemoryBoard'
import { MemoryResults } from './MemoryResults'
import { clock } from './presentation'
import { LEVELS, SESSION_MS } from './rules'
import { MAX_SCORE, scoreMemory } from './scoring'
import './memory.css'

interface PageProps {
  onFeedback: () => void
  onGameplayStart?: () => Promise<boolean>
  onGameplayActiveChange?: (active: boolean) => void
  eventGame?: MemoryChallenge
}

export default function MemoryFlashPage({ onFeedback, onGameplayStart, onGameplayActiveChange, eventGame }: PageProps) {
  const [game] = useState(() => eventGame ?? new MemoryChallenge())
  const state = useSyncExternalStore(game.subscribe, game.getSnapshot)
  const [showHelp, setShowHelp] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [assignedPlayer, setAssignedPlayer] = useState<string>()
  const interrupted = state.phase === 'interrupted'
  const gameplayActive = state.phase !== 'ready' && state.phase !== 'interrupted' && state.phase !== 'results'
  const seconds = 'seconds' in state ? state.seconds : 'result' in state
    ? Math.ceil((SESSION_MS - state.result.elapsedMs) / 1000) : SESSION_MS / 1000
  const cleared = 'seconds' in state ? clearedLevels(state) : 'result' in state ? state.result.cleared : 0

  useLayoutEffect(() => {
    if (!eventGame) onGameplayActiveChange?.(gameplayActive)
  }, [eventGame, gameplayActive, onGameplayActiveChange])

  useLayoutEffect(() => {
    if (eventGame) return // The event owns interruption and cleanup for the entire run.
    const interrupt = () => game.interrupt()
    function visibilityChanged() {
      if (document.hidden) interrupt()
    }
    document.addEventListener('visibilitychange', visibilityChanged)
    window.addEventListener('pagehide', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', visibilityChanged)
      window.removeEventListener('pagehide', interrupt)
      game.reset()
      onGameplayActiveChange?.(false)
    }
  }, [game, eventGame, onGameplayActiveChange])

  async function begin() {
    if (document.hidden) return
    if (!eventGame && !assignedPlayer && validatePlayerName(nameInput) === null) return
    if (!eventGame && !gameplayActive && onGameplayStart && !(await onGameplayStart())) return
    const player = eventGame ? undefined : assignedPlayer ?? assignPlayerName(nameInput) ?? undefined
    if (!eventGame && !player) return
    if (player) setAssignedPlayer(player)
    if ('seconds' in state) game.retry()
    else game.start(player)
    onFeedback()
  }

  return (
    <section
      className="shell memory-page"
      aria-labelledby="memory-heading"
      onKeyDown={(event) => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}
    >
      {!eventGame && (
        <div className="flash-tools">
          <a href="#/"><ArrowLeft size={17} aria-hidden="true" /> Arcade</a>
          {state.phase === 'ready' && (
            <button aria-haspopup="dialog" onClick={() => { onFeedback(); setShowHelp(true) }}>
              <CircleHelp size={17} aria-hidden="true" /> How to play
            </button>
          )}
          {'seconds' in state && (
            <button onClick={() => { void begin() }}><RotateCcw size={16} aria-hidden="true" /> Retry</button>
          )}
        </div>
      )}
      <div className="flash-header">
        <h1 id="memory-heading" className="display">
          Memory <span>Flash</span>{state.phase === 'results' && ' results'}
        </h1>
        {state.phase !== 'results' && (
          <dl className="flash-hud">
            <div>
              <dt>Time left</dt>
              <dd role="timer" aria-label="Time remaining" data-urgent={seconds <= 10}>
                <Clock3 size={20} aria-hidden="true" />{clock(seconds)}
              </dd>
            </div>
            <div>
              <dt>Score</dt>
              <dd>{scoreMemory(cleared).total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span></dd>
            </div>
          </dl>
        )}
      </div>
      {state.phase === 'results' ? (
        <MemoryResults result={state.result} onRetry={() => { void begin() }} />
      ) : state.phase === 'ready' || state.phase === 'interrupted' ? (
        <div className="flash-arena flash-intro">
          <div className="flash-intro-copy">
            {interrupted ? (
              <>
                <EyeOff size={36} aria-hidden="true" />
                <h2 className="display">Run interrupted</h2>
                <p>The tab was hidden. No score was saved. Retry for a new pattern.</p>
              </>
            ) : (
              <>
                <p className="flash-kicker"><span aria-hidden="true" className="slashes" /> {LEVELS} levels · 3 to 12 tiles</p>
                <h2 className="display">Watch. <span>Repeat.</span></h2>
                <p>Watch the tiles light up. When you see <strong>Your turn</strong>, tap them in order or press <kbd>1–9</kbd>.</p>
                <p>Each level adds one tile. A wrong tile ends the run.</p>
                {!eventGame && !assignedPlayer && (
                  <PlayerNameField id="memory-player" value={nameInput} onChange={setNameInput} />
                )}
              </>
            )}
            {assignedPlayer && interrupted && <p className="player-name-status">Playing as <bdi>{assignedPlayer}</bdi></p>}
            <button
              className="flash-action action"
              autoFocus={interrupted}
              disabled={!eventGame && !assignedPlayer && validatePlayerName(nameInput) === null}
              onClick={() => { void begin() }}
            >
              {interrupted ? <RotateCcw aria-hidden="true" size={18} /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
              {interrupted ? 'Retry' : 'Start challenge'}
            </button>
          </div>
          <img src={memoryFlash.artwork} alt="" />
        </div>
      ) : (
        <MemoryBoard
          state={state}
          onSelect={(tile) => { if (game.select(state, tile) === 'correct') onFeedback() }}
        />
      )}
      {showHelp && (
        <Dialog title="How to play" onDismiss={() => setShowHelp(false)}>
          <ol className="text-muted mt-5 list-decimal space-y-3 pl-5">
            <li>Watch three tiles flash one at a time. Wait for “Your turn”.</li>
            <li>Repeat the pattern in order. Tap the tiles, press 1–9 or use the arrow keys and Enter or Space.</li>
            <li>Each clear adds one tile. Clear all ten levels before the 2 minute 30 second timer runs out.</li>
            <li>A wrong tile ends the run. You earn 40 points per tile in fully cleared levels. Leaving the tab cancels an unfinished run.</li>
          </ol>
        </Dialog>
      )}
    </section>
  )
}
