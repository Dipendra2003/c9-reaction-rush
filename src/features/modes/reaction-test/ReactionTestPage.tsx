import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, CircleHelp, Clock3, RotateCcw, TriangleAlert } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { PlayerNameField } from '../../../components/PlayerNameField'
import { assignPlayerName, playerName as validatePlayerName } from '../../event/player'
import { ReactionChallenge, type ReactionState } from './challenge'
import { milliseconds, outcomeLabel, roundChange } from './presentation'
import { ReactionField } from './ReactionField'
import { ReactionResults } from './ReactionResults'
import { FALSE_START_PENALTY, MAX_SCORE, ROUND_COUNT, TIMEOUT_MS, summarize } from './scoring'
import './reaction.css'

function announcement(state: ReactionState) {
  switch (state.phase) {
    case 'ready': return 'Ready for five rounds.'
    case 'countdown': return state.count === 'GO' ? 'Get set. Keep waiting.' : String(state.count)
    case 'waiting': return 'Wait for the signal.'
    case 'go': return 'Go now!'
    case 'interrupted': return 'Round paused. Restart the round to continue.'
    case 'result': {
      const { result } = state
      const label = result.kind === 'valid' ? milliseconds(result.timeMs) : outcomeLabel(result)
      return `Round ${state.rounds.length}. ${label}. ${roundChange(result)} points.`
    }
    case 'finished': return `Challenge complete. ${summarize(state.rounds).total} points.`
  }
}

interface PageProps {
  onFeedback: () => void
  onGameplayStart?: () => Promise<boolean>
  onGameplayActiveChange?: (active: boolean) => void
  eventGame?: ReactionChallenge
}

export default function ReactionTestPage({ onFeedback, onGameplayStart, onGameplayActiveChange, eventGame }: PageProps) {
  const [game] = useState(() => eventGame ?? new ReactionChallenge())
  const state = useSyncExternalStore(game.subscribe, game.getSnapshot)
  const [showHelp, setShowHelp] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [assignedPlayer, setAssignedPlayer] = useState<string>()
  const { rounds, phase } = state
  const gameplayActive = phase !== 'ready' && phase !== 'finished' && phase !== 'interrupted'
  const current = phase === 'result' || phase === 'finished' ? rounds.length : rounds.length + 1

  useLayoutEffect(() => {
    if (!eventGame) onGameplayActiveChange?.(gameplayActive)
  }, [eventGame, gameplayActive, onGameplayActiveChange])

  useLayoutEffect(() => {
    if (eventGame) return // The event owns interruption and cleanup for the entire run.
    const interrupt = () => game.interrupt()
    function onVisibilityChange() {
      if (document.hidden) interrupt()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', interrupt)
      game.reset()
      onGameplayActiveChange?.(false)
    }
  }, [game, eventGame, onGameplayActiveChange])

  const respond = useCallback(() => {
    if (document.hidden) game.interrupt()
    else if (game.respond()) onFeedback()
  }, [game, onFeedback])

  async function advance() {
    if (document.hidden) return
    if (!eventGame && phase === 'ready') {
      if (!assignedPlayer && validatePlayerName(nameInput) === null) return
      if (onGameplayStart && !(await onGameplayStart())) return
      const player = assignedPlayer ?? assignPlayerName(nameInput)
      if (!player) return
      setAssignedPlayer(player)
      game.advance(player)
    } else if (!eventGame && phase === 'interrupted') {
      if (onGameplayStart && !(await onGameplayStart())) return
      game.advance()
    } else game.advance()
    onFeedback()
  }

  async function retry() {
    if (!eventGame && onGameplayStart && !(await onGameplayStart())) return
    game.reset()
    if (assignedPlayer) game.advance(assignedPlayer)
    else game.advance()
    onFeedback()
  }

  function reset() {
    game.reset()
    onFeedback()
  }

  return (
    <section
      className="reaction-page shell"
      aria-labelledby="reaction-heading"
      onKeyDown={(event) => {
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}
    >
      {!eventGame && (
        <div className="reaction-tools">
          <a href="#/"><ArrowLeft size={17} aria-hidden="true" /> Arcade</a>
          {phase === 'ready' ? (
            <button aria-haspopup="dialog" onClick={() => { onFeedback(); setShowHelp(true) }}>
              <CircleHelp size={17} aria-hidden="true" /> How to play
            </button>
          ) : phase !== 'finished' && (
            <button onClick={reset} aria-label="Restart challenge">
              <RotateCcw size={16} aria-hidden="true" /> Restart
            </button>
          )}
        </div>
      )}
      <div className="reaction-header">
        <h1 id="reaction-heading" className="display">
          Reaction <span className="text-accent">Test</span>{phase === 'finished' && ' results'}
        </h1>
        {phase !== 'finished' && (
          <dl className="reaction-hud">
            <div>
              <dt>Round</dt>
              <dd>{current} <span>/ {ROUND_COUNT}</span></dd>
            </div>
            <div>
              <dt>Score</dt>
              <dd>{summarize(rounds).total.toLocaleString('en-US')} <span>/ {MAX_SCORE.toLocaleString('en-US')}</span></dd>
            </div>
          </dl>
        )}
      </div>
      <p className="sr-only" aria-live="assertive" aria-atomic="true">{announcement(state)}</p>
      {phase === 'finished' ? (
        <ReactionResults
          rounds={rounds}
          saved={state.saved}
          onRetry={() => { void retry() }}
        />
      ) : (
        <>
          {!eventGame && phase === 'ready' && !assignedPlayer && (
            <PlayerNameField id="reaction-player" value={nameInput} onChange={setNameInput} />
          )}
          {!eventGame && assignedPlayer && (phase === 'ready' || phase === 'interrupted') && (
            <p className="player-name-status">Playing as <bdi>{assignedPlayer}</bdi></p>
          )}
          <ReactionField
            state={state}
            onAdvance={() => { void advance() }}
            onRespond={respond}
            canStart={eventGame !== undefined || phase !== 'ready' || validatePlayerName(nameInput) !== null}
          />
          <div className="reaction-notes">
            <span><Clock3 size={16} aria-hidden="true" /> {TIMEOUT_MS / 1_000}s to respond</span>
            <span><TriangleAlert size={16} aria-hidden="true" /> False start −{FALSE_START_PENALTY} pts</span>
          </div>
          <ol className="round-history" aria-label="Round history">
            {Array.from({ length: ROUND_COUNT }, (_, index) => {
              const round = rounds[index]
              return (
                <li
                  key={index}
                  aria-current={index + 1 === current ? 'step' : undefined}
                  data-outcome={round?.kind}
                >
                  <span><span className="sr-only">Round </span>0{index + 1}</span>
                  <strong>{!round ? '—' : round.kind === 'valid' ? milliseconds(round.timeMs) : outcomeLabel(round)}</strong>
                </li>
              )
            })}
          </ol>
        </>
      )}
      {showHelp && (
        <Dialog title="How to play" onDismiss={() => setShowHelp(false)}>
          <ol className="text-muted mt-5 list-decimal space-y-3 pl-5">
            <li>Start a round. Let the blue countdown finish, including its “GO”.</li>
            <li>Wait through amber. A false start ends the round and costs 100 points.</li>
            <li>When the panel turns green, click, tap or press Space or Enter within three seconds.</li>
          </ol>
          <p className="mt-5">Faster reactions earn up to 600 points per round. Only valid responses count toward your average and best time.</p>
        </Dialog>
      )}
    </section>
  )
}
