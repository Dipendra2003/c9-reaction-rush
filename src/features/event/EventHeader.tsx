import { LogOut, Maximize, Minimize } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { modeIds } from '../../game/engine'
import { APP_VERSION } from '../../app/buildInfo'
import type { EventState } from './challenge'

function Fullscreen() {
  const [active, setActive] = useState(!!document.fullscreenElement)
  const [failed, setFailed] = useState(false)
  const label = active ? 'Exit fullscreen' : 'Enter fullscreen'
  const Icon = active ? Minimize : Maximize

  useEffect(() => {
    const wasFullscreen = !!document.fullscreenElement
    const changed = () => setActive(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      document.removeEventListener('fullscreenchange', changed)
      if (!wasFullscreen && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => undefined)
      }
    }
  }, [])

  async function toggle() {
    setFailed(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFailed(true)
    }
  }

  if (!document.fullscreenEnabled) return null
  return (
    <>
      <button className="icon-button" aria-label={label} title={label} onClick={() => { void toggle() }}>
        <Icon size={18} aria-hidden="true" />
      </button>
      {failed && <p role="alert" className="event-fullscreen-error">Fullscreen unavailable. You can keep playing.</p>}
    </>
  )
}

function ExitEvent({ onExit, playing }: { onExit: () => void; playing: boolean }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <button className="event-exit" aria-haspopup="dialog" onClick={() => setConfirm(true)}>
        <LogOut size={17} aria-hidden="true" /> Exit event
      </button>
      {confirm && (
        <Dialog title="Exit event?" onDismiss={() => setConfirm(false)}>
          <p className="text-muted mt-4">
            Ending this run clears your name and progress. Previous scores stay on this device.
            {playing && ' The game clock keeps running while you decide.'}
          </p>
          <div className="event-confirm">
            <button className="event-action action" onClick={() => setConfirm(false)}>Keep playing</button>
            <button className="event-action secondary" onClick={onExit}>End run</button>
          </div>
        </Dialog>
      )}
    </>
  )
}

export function EventHeader({ state, onExit }: { state: EventState; onExit: () => void }) {
  const mode = 'mode' in state ? state.mode : null
  const index = mode ? modeIds.indexOf(mode) : -1
  return (
    <header className="site-header">
      <div className="shell event-bar">
        <span className="brand">
          <img width="32" height="32" src={import.meta.env.BASE_URL + 'icons/bolt.svg'} alt="" />
          <span className="display">C9 <span className="text-accent">Rush</span></span>
          <span className="release-version" aria-label={`Version ${APP_VERSION}`}>{APP_VERSION}</span>
        </span>
        {mode ? (
          <div className="event-progress" role="status">
            Game {index + 1} of {modeIds.length}
            <span aria-hidden="true">
              {modeIds.map((id, i) => <i key={id} data-leg={id} data-filled={i <= index} />)}
            </span>
          </div>
        ) : (
          <span className="event-brand">Event Challenge</span>
        )}
        <div className="event-controls">
          {(state.phase === 'intro' || state.phase === 'playing') && (
            <ExitEvent onExit={onExit} playing={state.phase === 'playing'} />
          )}
          <Fullscreen />
        </div>
      </div>
    </header>
  )
}
