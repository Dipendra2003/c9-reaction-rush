import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import ReactionTestPage from '../modes/reaction-test/ReactionTestPage'
import PrecisionTapPage from '../modes/precision-tap/PrecisionTapPage'
import MemoryFlashPage from '../modes/memory-flash/MemoryFlashPage'
import { EventChallenge, type EventState } from './challenge'
import { EventHeader } from './EventHeader'
import { EventLobby } from './EventLobby'
import { EventResults } from './EventResults'
import './event.css'

/** Only time out player-paced screens. Precision and Memory have their own hard limits. */
function IdleReset({ event }: { event: EventChallenge }) {
  const [warning, setWarning] = useState(false)
  useEffect(() => {
    let warningTimer: number
    let resetTimer: number
    function clear() {
      window.clearTimeout(warningTimer)
      window.clearTimeout(resetTimer)
    }
    function activity() {
      clear()
      setWarning(false)
      warningTimer = window.setTimeout(() => setWarning(true), 60_000)
      resetTimer = window.setTimeout(() => event.reset('inactive'), 90_000)
    }
    const events = ['pointerdown', 'keydown', 'input', 'scroll', 'click']
    for (const type of events) window.addEventListener(type, activity)
    activity()
    return () => {
      clear()
      for (const type of events) window.removeEventListener(type, activity)
    }
  }, [event])

  return warning ? (
    <p className="event-idle" role="status">Returning to welcome in 30 seconds. Tap or press a key to stay.</p>
  ) : null
}

function ActiveGame({ state, onFeedback }: {
  state: Extract<EventState, { phase: 'playing' | 'finishing' }>
  onFeedback: () => void
}) {
  switch (state.mode) {
    case 'reaction-test': return <ReactionTestPage eventGame={state.game} onFeedback={onFeedback} />
    case 'precision-tap': return <PrecisionTapPage eventGame={state.game} onFeedback={onFeedback} />
    case 'memory-flash': return <MemoryFlashPage eventGame={state.game} onFeedback={onFeedback} />
  }
}

export default function EventPage({
  onFeedback, onGameplayStart, onGameplayActiveChange,
}: { onFeedback: () => void; onGameplayStart?: () => Promise<boolean>; onGameplayActiveChange?: (active: boolean) => void }) {
  const [event] = useState(() => new EventChallenge())
  const state = useSyncExternalStore(event.subscribe, event.getSnapshot)
  const root = useRef<HTMLDivElement>(null)
  const watchIdle = state.phase === 'setup' || state.phase === 'intro' || state.phase === 'results'
    || (state.phase === 'playing' && state.mode === 'reaction-test')
  const gameplayActive = state.phase === 'setup' || state.phase === 'intro' || state.phase === 'playing' || state.phase === 'finishing'

  useLayoutEffect(() => {
    onGameplayActiveChange?.(gameplayActive)
  }, [gameplayActive, onGameplayActiveChange])

  useLayoutEffect(() => () => onGameplayActiveChange?.(false), [onGameplayActiveChange])

  useLayoutEffect(() => {
    function interrupt() {
      if (event.getSnapshot().phase !== 'welcome') event.reset('interrupted')
    }
    function visibilityChanged() {
      if (document.hidden) interrupt()
    }
    document.addEventListener('visibilitychange', visibilityChanged)
    window.addEventListener('pagehide', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', visibilityChanged)
      window.removeEventListener('pagehide', interrupt)
      event.reset()
      onGameplayActiveChange?.(false)
    }
  }, [event, onGameplayActiveChange])

  async function startChallenge() {
    if (onGameplayStart && !(await onGameplayStart())) return
    onFeedback()
    event.setup()
  }

  async function replayChallenge() {
    if (onGameplayStart && !(await onGameplayStart())) return
    onFeedback()
    event.setup()
  }

  useLayoutEffect(() => {
    if (state.phase === 'finishing') return
    root.current?.scrollIntoView?.({ block: 'start' })
    // The live game fields manage their own focus and keyboard shortcuts.
    if (state.phase !== 'playing') root.current?.querySelector('h1')?.focus({ preventScroll: true })
  }, [state.phase])

  return (
    <div
      ref={root}
      className="event-page"
      onKeyDown={(e) => {
        if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
      }}
    >
      <EventHeader state={state} onExit={() => event.reset('cancelled')} />
      {state.phase === 'playing' || state.phase === 'finishing' ? (
        <ActiveGame state={state} onFeedback={onFeedback} />
      ) : state.phase === 'results' ? (
        <EventResults report={state.report} onReplay={() => { void replayChallenge() }} />
      ) : (
        <EventLobby state={state} event={event} onFeedback={onFeedback} onStartChallenge={() => { void startChallenge() }} />
      )}
      {watchIdle && <IdleReset key={state.phase} event={event} />}
    </div>
  )
}
