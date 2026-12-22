import { ArrowLeft, ArrowRight, Check, Clock3, Play, Trophy, UserRound } from 'lucide-react'
import { useState } from 'react'
import { modeIds, type ModeId } from '../../game/engine'
import { modes } from '../modes/catalog'
import type { EventChallenge, EventState, ResetReason } from './challenge'
import { GUEST, MAX_NICKNAME, playerName } from './player'
import { EVENT_MAX } from './scoring'

type Lobby = Extract<EventState, { phase: 'welcome' | 'setup' | 'intro' }>
type LobbyProps = { state: Lobby; event: EventChallenge; onFeedback: () => void }

const notices: Record<ResetReason, string> = {
  interrupted: 'The tab was hidden. The previous session has been cleared.',
  cancelled: 'Run cancelled. Ready for the next player.',
  inactive: 'The previous session closed after inactivity.',
}

const briefing = {
  'reaction-test': {
    format: '5 rounds',
    hint: 'Let the blue countdown finish, including GO. Wait through amber. When the panel turns green, tap it or press Space.',
    rule: 'You have 3 seconds. A false start costs 100 points.',
  },
  'precision-tap': {
    format: '30 targets · 24 seconds',
    hint: 'Tap each circle or press the number on it. The targets shrink and speed up every 8 seconds.',
    rule: 'One shot per target. Hit 5 in a row for 100 bonus points.',
  },
  'memory-flash': {
    format: '10 levels · Up to 2:30',
    hint: 'Watch the tiles light up. At “Your turn”, repeat the pattern by tapping the tiles or pressing 1–9.',
    rule: 'Each level adds a tile. One wrong tile ends the game.',
  },
} satisfies Record<ModeId, { format: string; hint: string; rule: string }>

function Lineup({ state }: { state: Lobby }) {
  return (
    <ol className="event-lineup" aria-label="Game sequence">
      {modeIds.map((id, index) => {
        const active = state.phase === 'intro' && state.mode === id
        const entry = state.phase === 'intro' && state.completed.find((game) => game.mode === id)
        return (
          <li key={id} data-leg={id} aria-current={active ? 'step' : undefined}>
            <span className="event-index" aria-hidden="true">{entry ? <Check size={19} /> : '0' + (index + 1)}</span>
            <img src={modes[id].artwork} alt="" />
            <div>
              <h2 className="display">{modes[id].name}</h2>
              <p>{entry ? 'Complete · ' + entry.points.toLocaleString('en-US') + ' pts' : briefing[id].format}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function PlayerSetup({ event, onFeedback }: Omit<LobbyProps, 'state'>) {
  const [input, setInput] = useState('')
  const player = playerName(input)
  return (
    <form autoComplete="off" onSubmit={(e) => {
      e.preventDefault()
      if (event.prepare(input)) onFeedback()
    }}>
      <p className="eyebrow"><UserRound size={17} aria-hidden="true" /> Player setup</p>
      <h1 className="display" tabIndex={-1}>Who's <span>playing?</span></h1>
      <label htmlFor="event-player">Nickname <span>(optional)</span></label>
      <input
        id="event-player" placeholder={GUEST} maxLength={MAX_NICKNAME} autoComplete="off"
        autoCapitalize="off" spellCheck={false} value={input}
        onChange={(e) => setInput(e.target.value)}
        aria-invalid={!player} aria-describedby="event-privacy event-name-hint"
      />
      <p id="event-name-hint" role="status">
        {!player && 'Start with a letter or number. Use letters, numbers, spaces, dots, dashes or underscores.'}
      </p>
      <p id="event-privacy">
        Leave blank to play as Guest. Your name and score will appear on this device’s event leaderboard.
      </p>
      <button className="event-action action" disabled={!player}>
        {input.trim() ? 'Continue' : 'Continue as Guest'} <ArrowRight size={19} aria-hidden="true" />
      </button>
    </form>
  )
}

export function EventLobby({ state, event, onFeedback }: LobbyProps) {
  return (
    <section className="shell event-lobby" data-leg={state.phase === 'intro' ? state.mode : undefined}>
      <div className="event-copy">
        {state.phase === 'welcome' ? (
          <>
            <p className="eyebrow"><span className="slashes" aria-hidden="true" /> Three games · One score</p>
            <h1 className="display" tabIndex={-1}>Event <span>Challenge</span></h1>
            <p className="event-lede">Test your reflexes, aim and memory in order. Finish all three games to post your score on this device.</p>
            <div className="event-facts">
              <span><Trophy size={18} aria-hidden="true" /> {EVENT_MAX.toLocaleString('en-US')} points</span>
              <span><Clock3 size={18} aria-hidden="true" /> Allow 3–4 min</span>
            </div>
            {state.reason && <p role="status" className="event-notice">{notices[state.reason]}</p>}
            <button className="event-action action" onClick={() => { onFeedback(); event.setup() }}>
              <Play size={19} fill="currentColor" aria-hidden="true" /> Start Challenge
            </button>
          </>
        ) : state.phase === 'setup' ? (
          <PlayerSetup event={event} onFeedback={onFeedback} />
        ) : (
          <>
            <p className="eyebrow"><span className="slashes" aria-hidden="true" /> {briefing[state.mode].format}</p>
            <h1 className="display" tabIndex={-1}>{modes[state.mode].name}</h1>
            <p className="event-lede">{briefing[state.mode].hint}</p>
            <p className="event-rule">{briefing[state.mode].rule}</p>
            <button className="event-action action" onClick={() => { onFeedback(); event.startGame() }}>
              <Play size={19} fill="currentColor" aria-hidden="true" /> Start {modes[state.mode].name}
            </button>
            <p className="event-player">Playing as <bdi>{state.player}</bdi></p>
          </>
        )}
        {state.phase !== 'intro' && (
          <div>
            {state.phase === 'welcome' ? (
              <a className="event-back" href="#/"><ArrowLeft size={17} aria-hidden="true" /> Return to Arcade</a>
            ) : (
              <button className="event-back" onClick={() => event.reset()}>
                <ArrowLeft size={17} aria-hidden="true" /> Back
              </button>
            )}
          </div>
        )}
      </div>
      <Lineup state={state} />
    </section>
  )
}
