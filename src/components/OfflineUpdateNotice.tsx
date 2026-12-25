import { RefreshCw } from 'lucide-react'

export type OfflineUpdateNoticeStatus = 'idle' | 'activating' | 'activated' | 'blocked' | 'error'

interface OfflineUpdateNoticeProps {
  gameplayActive: boolean
  status: OfflineUpdateNoticeStatus
  updateWaiting: boolean
  onLater: () => void
  onUpdateNow: () => void
}

export function OfflineUpdateNotice({
  gameplayActive, status, updateWaiting, onLater, onUpdateNow,
}: OfflineUpdateNoticeProps) {
  const message = status === 'activated'
    ? gameplayActive
      ? 'The update is ready. Finish or exit your current game to safely reload.'
      : 'The update is installed. Reloading now.'
    : status === 'activating'
      ? 'Preparing the update. Your current version remains available.'
      : status === 'error'
        ? 'The update could not be activated. Your current version is still available.'
        : status === 'blocked'
          ? 'The update could not be activated safely. Finish or close other game tabs, then try again; your current version is still available.'
        : gameplayActive
          ? 'Finish or exit your current game before updating. Your run will not be interrupted.'
          : 'A new game version is ready to install.'

  return (
    <aside className="offline-update-notice" aria-labelledby="offline-update-title">
      <div className="offline-update-copy">
        <h2 id="offline-update-title"><RefreshCw size={17} aria-hidden="true" /> New game version available</h2>
        <p role="status" aria-live="polite">{message}</p>
        <p>Later hides this notice for the current app session only. It does not defer browser activation; the browser may activate the update after all tabs or windows controlled by the older worker close.</p>
      </div>
      <div className="offline-update-actions">
        {status !== 'activated' && (
          <button
            className="action offline-update-primary"
            type="button"
            disabled={!updateWaiting || gameplayActive || status === 'activating'}
            onClick={onUpdateNow}
          >
            {status === 'activating' ? 'Updating…' : 'Update Now'}
          </button>
        )}
        {status !== 'activating' && status !== 'activated' && (
          <button className="offline-update-later" type="button" onClick={onLater}>
            Later
          </button>
        )}
      </div>
    </aside>
  )
}