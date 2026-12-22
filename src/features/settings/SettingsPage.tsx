import { CloudCheck, CloudOff } from 'lucide-react'
import { Switch } from '../../components/Switch'
import type { Settings } from './settings'

interface SettingsProps {
  settings: Settings
  offlineReady: boolean | null
  onChange: (next: Settings) => void
}

export function SettingsPage({ settings, offlineReady, onChange }: SettingsProps) {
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
