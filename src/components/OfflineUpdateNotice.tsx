import { RefreshCw } from 'lucide-react'

export type OfflineUpdateNoticeStatus =
  | 'idle'
  | 'requested'
  | 'checking'
  | 'blocked-gameplay'
  | 'blocked-unknown'
  | 'client-unresponsive'
  | 'activating'
  | 'activated'
  | 'communication-failure'
  | 'timeout'
  | 'stale-worker'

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
  const message = status === 'requested'
    ? 'Update requested. Checking other tabs for active gameplay.'
    : status === 'checking'
      ? 'Checking other tabs for active gameplay. Your current version remains available.'
      : status === 'blocked-gameplay'
        ? 'Update blocked: another tab has an active game. Finish or close that game, then try again.'
        : status === 'blocked-unknown'
          ? 'The older update worker reported a safety block without details. Make sure other app tabs are idle and up to date, then try again.'
        : status === 'client-unresponsive'
          ? 'Update blocked: another tab is unresponsive or running an incompatible version. Close or refresh that tab, then try again.'
          : status === 'activating'
            ? 'Safety checks passed. Activating the update; this page will reload only after the new worker controls it.'
            : status === 'activated'
              ? gameplayActive
                ? 'The update is ready. Finish or exit your current game to safely reload.'
                : 'The update is installed. Reloading now.'
              : status === 'communication-failure'
                ? 'Could not communicate with the waiting update worker. Your current version is still available; try again.'
                : status === 'timeout'
                  ? 'Timed out waiting for the update worker or controller change. Your current version is still available; try again.'
                  : status === 'stale-worker'
                    ? 'The waiting update changed before activation. Check again when a new update is available.'
                    : gameplayActive
                      ? 'Finish or exit your current game before updating. Your run will not be interrupted.'
                      : 'A new game version is ready to install.'

  const updateInProgress = status === 'requested' || status === 'checking' || status === 'activating'
  const title = updateWaiting
    ? 'New game version available'
    : status === 'stale-worker'
      ? 'Update changed'
      : status === 'activated'
        ? 'Update installed'
        : 'Update status'

  return (
    <aside className="offline-update-notice" aria-labelledby="offline-update-title">
      <div className="offline-update-copy">
        <h2 id="offline-update-title"><RefreshCw size={17} aria-hidden="true" /> {title}</h2>
        <p role="status" aria-live="polite">{message}</p>
      </div>
      <div className="offline-update-actions">
        {status !== 'activated' && (
          <button
            className="action offline-update-primary"
            type="button"
            disabled={!updateWaiting || gameplayActive || updateInProgress}
            onClick={onUpdateNow}
          >
            {status === 'requested' ? 'Requesting…' : status === 'checking' ? 'Checking…' : status === 'activating' ? 'Updating…' : 'Update Now'}
          </button>
        )}
        {!updateInProgress && status !== 'activated' && (
          <button className="offline-update-later" type="button" onClick={onLater}>
            Later
          </button>
        )}
      </div>
    </aside>
  )
}