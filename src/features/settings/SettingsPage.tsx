import { CloudCheck, CloudOff } from 'lucide-react'
import { Switch } from '../../components/Switch'
import { APP_BUILD_ID, APP_VERSION } from '../../app/buildInfo'
import type { OfflineLifecycleState } from '../../offline/register'
import type { Settings } from './settings'

interface SettingsProps {
  settings: Settings
  offlineReady: boolean | null
  offlineLifecycle: OfflineLifecycleState
  onChange: (next: Settings) => void
}

export function SettingsPage({ settings, offlineReady, offlineLifecycle, onChange }: SettingsProps) {
  const serviceWorkerStatus = offlineLifecycle.activeWorkerState === 'active'
    ? 'Active and controlling this page'
    : offlineLifecycle.activeWorkerState === 'active-uncontrolled'
      ? 'Active, not controlling this page'
      : offlineLifecycle.activeWorkerState === 'installing'
        ? 'Installing'
        : offlineLifecycle.registration === 'unsupported'
          ? 'Not supported'
          : offlineLifecycle.registration === 'error'
            ? 'Unavailable'
            : offlineLifecycle.registration === 'registering'
              ? 'Registering'
              : 'Not registered'

  return (
    <section className="shell subpage">
      <h1 className="display">Settings</h1>
      <p className="text-muted mt-4">Adjust sound and motion for this device.</p>
      <div className="panel mt-8">
        <Switch
          label="Sound effects"
          description="Play short tones for guides, game actions and previews."
          checked={settings.sound}
          onChange={(sound) => onChange({ ...settings, sound })}
        />
        <Switch
          label="Reduce motion"
          description="Limit interface animations. Your device’s reduced motion setting is always respected."
          checked={settings.reducedMotion}
          onChange={(reducedMotion) => onChange({ ...settings, reducedMotion })}
        />
      </div>
      <section className="settings-runtime panel mt-8" aria-labelledby="settings-runtime-heading">
        <header className="settings-runtime-header">
          <div>
            <p className="settings-runtime-eyebrow">Runtime status</p>
            <h2 id="settings-runtime-heading">App information</h2>
            <p className="settings-runtime-description">Build identity, active worker and offline readiness for this browser.</p>
          </div>
        </header>
        <dl className="settings-runtime-grid">
          <div className="settings-runtime-item">
            <dt>Application version</dt>
            <dd><span className="settings-runtime-version">{APP_VERSION}</span></dd>
          </div>
          <div className="settings-runtime-item">
            <dt>Build ID</dt>
            <dd><code>{APP_BUILD_ID}</code></dd>
          </div>
          <div className="settings-runtime-item">
            <dt>Service Worker</dt>
            <dd className="settings-runtime-status" data-state={offlineLifecycle.activeWorkerState}>
              <span className="settings-runtime-dot" aria-hidden="true" />{serviceWorkerStatus}
            </dd>
          </div>
          <div className="settings-runtime-item">
            <dt>Active cache version</dt>
            <dd><code>{offlineLifecycle.activeCacheVersion ?? 'Unavailable'}</code></dd>
          </div>
          <div className="settings-runtime-item">
            <dt>Waiting update</dt>
            <dd className="settings-runtime-status" data-state={offlineLifecycle.updateWaiting ? 'waiting' : 'idle'}>
              {offlineLifecycle.updateWaiting && <span className="settings-runtime-dot" aria-hidden="true" />}
              {offlineLifecycle.updateWaiting
                ? `Waiting · ${offlineLifecycle.waitingCacheVersion ?? 'version unavailable'}`
                : 'None'}
            </dd>
          </div>
          <div className="settings-runtime-item">
            <dt>Offline readiness</dt>
            <dd className="settings-runtime-status" data-state={offlineReady === null ? 'checking' : offlineReady ? 'ready' : 'error'}>
              <span className="settings-runtime-dot" aria-hidden="true" />
              {offlineReady === null ? 'Not checked' : offlineReady ? 'Ready' : 'Not ready'}
            </dd>
          </div>
        </dl>
      </section>
      {offlineReady !== null && (
        <p className="text-muted mt-6 flex items-center gap-3 text-sm" role="status">
          {offlineReady ? (
            <><CloudCheck className="text-accent" aria-hidden="true" /> Ready for offline use</>
          ) : (
            <><CloudOff aria-hidden="true" /> Offline setup failed. You can still use the arcade online.</>
          )}
        </p>
      )}
    </section>
  )
}
