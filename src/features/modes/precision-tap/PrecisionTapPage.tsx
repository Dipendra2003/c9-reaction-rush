import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, CircleHelp, Clock3, EyeOff, Flame, Play, RotateCcw, Target, Zap } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { PlayerNameField } from '../../../components/PlayerNameField'
import { assignPlayerName, playerName as validatePlayerName } from '../../event/player'
import { PrecisionChallenge } from './challenge'
import { precisionTap } from './index'
import { PrecisionField } from './PrecisionField'
import { PrecisionResults } from './PrecisionResults'
import { DURATION_MS, STAGES, TARGET_COUNT } from './rules'
import { MAX_SCORE, scorePrecision } from './scoring'
import './precision.css'

interface PageProps {
  onFeedback: () => void
  onGameplayStart?: () => Promise<boolean>
  onGameplayActiveChange?: (active: boolean) => void
  eventGame?: PrecisionChallenge
}

export default function PrecisionTapPage({ onFeedback, onGameplayStart, onGameplayActiveChange, eventGame }: PageProps) {
  const [game] = useState(() => eventGame ?? new PrecisionChallenge())
  const state = useSyncExternalStore(game.subscribe, game.getSnapshot)
  const [showHelp, setShowHelp] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [assignedPlayer, setAssignedPlayer] = useState<string>()
  const active = state.phase === 'countdown' || state.phase === 'playing'
  const interrupted = state.phase === 'interrupted'
  const gameplayActive = active
  const remaining = state.phase === 'playing' ? state.remainingMs : DURATION_MS
  const stats = scorePrecision('outcomes' in state ? state.outcomes : [])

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
    if (!eventGame && !active && onGameplayStart && !(await onGameplayStart())) return
    const player = eventGame ? undefined : assignedPlayer ?? assignPlayerName(nameInput) ?? undefined
    if (!eventGame && !player) return
    if (player) setAssignedPlayer(player)
    if (active) game.retry()
    else game.start(player)
    onFeedback()
  }

  return (
    <section
      className="shell precision-page"
      aria-labelledby="precision-heading"
      onKeyDown={(event) => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}
    >
      {!eventGame && (
        <div className="tap-tools">
          <a href="#/"><ArrowLeft size={17} aria-hidden="true" /> Arcade</a>
          {state.phase === 'ready' && (
            <button aria-haspopup="dialog" onClick={() => { onFeedback(); setShowHelp(true) }}>
              <CircleHelp size={17} aria-hidden="true" /> How to play
            </button>
          )}
          {active && (
            <button onClick={() => { void begin() }}><RotateCcw size={16} aria-hidden="true" /> Retry</button>
          )}
        </div>
      )}
      <div className="tap-header">
        <h1 id="precision-heading" className="display">
          Precision <span>Tap</span>{state.phase === 'results' && ' results'}
        </h1>
        {state.phase !== 'results' && (
          <dl className="tap-hud">
            <div>
              <dt>Time left</dt>
              <dd role="timer" aria-label="Time remaining" data-urgent={remaining <= 5_000}>
                <Clock3 size={20} aria-hidden="true" />
                {(Math.ceil(remaining / 100) / 10).toFixed(1)} s
              </dd>
            </div>
            <div>
              <dt>Score</dt>
              <dd>{stats.total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span></dd>
            </div>
          </dl>
        )}
      </div>

      {state.phase === 'results' ? (
        <PrecisionResults outcomes={state.outcomes} saved={state.saved} stats={stats} onPlayAgain={() => { void begin() }} />
      ) : active ? (
        <PrecisionField
          state={state}
          stats={stats}
          onInput={(target, input) => { if (game.respond(target, input)) onFeedback() }}
        />
      ) : (
        <>
          <div className="tap-range tap-intro">
            {interrupted ? (
              <>
                <EyeOff size={40} aria-hidden="true" />
                <h2 className="display">Run interrupted</h2>
                <p>The tab was hidden. No score was saved.</p>
              </>
            ) : (
              <>
                <img src={precisionTap.artwork} alt="" />
                <h2 className="display">Ready?</h2>
                <p>Tap the circle or press its number <kbd>1–9</kbd>.<br />One shot each. Targets shrink and speed up.</p>
                {!eventGame && !assignedPlayer && (
                  <PlayerNameField id="precision-player" value={nameInput} onChange={setNameInput} />
                )}
              </>
            )}
            {assignedPlayer && interrupted && <p className="player-name-status">Playing as <bdi>{assignedPlayer}</bdi></p>}
            <button
              className="action tap-action"
              autoFocus={interrupted}
              disabled={!eventGame && !assignedPlayer && validatePlayerName(nameInput) === null}
              onClick={() => { void begin() }}
            >
              {interrupted ? <RotateCcw size={18} aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}
              {interrupted ? 'Retry' : 'Start challenge'}
            </button>
          </div>
          <div className="tap-notes">
            <span><Target size={17} aria-hidden="true" /> {TARGET_COUNT} targets</span>
            <span><Zap size={17} aria-hidden="true" /> {STAGES.length} stages</span>
            <span><Flame size={17} aria-hidden="true" /> +100 every 5 hits in a row</span>
          </div>
        </>
      )}
      {showHelp && (
        <Dialog title="How to play" onDismiss={() => setShowHelp(false)}>
          <ol className="text-muted mt-5 list-decimal space-y-3 pl-5">
            <li>After the countdown, you have {DURATION_MS / 1000} seconds to hit {TARGET_COUNT} targets.</li>
            <li>Tap the circle or press the number shown on it. The first shot counts. A wrong key, an off-target tap or letting the target expire breaks your streak.</li>
            <li>Targets get smaller and faster every eight seconds. Stay on this tab until the run ends.</li>
          </ol>
          <p className="mt-5">Earn 80 points per hit and 100 extra for every five consecutive hits. Lower accuracy reduces your score.</p>
        </Dialog>
      )}
    </section>
  )
}
