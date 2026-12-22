import { readLocal, writeLocal, type LocalRead } from '../../services/storage'

const settingsKey = 'c9-reaction-rush:settings:v1'

export type Settings = Readonly<{
  sound: boolean
  reducedMotion: boolean
}>

const defaults: Settings = Object.freeze({ sound: true, reducedMotion: false })

function isSettings(value: unknown): value is Settings {
  return (
    typeof value === 'object' && value !== null &&
    'sound' in value && typeof value.sound === 'boolean' &&
    'reducedMotion' in value && typeof value.reducedMotion === 'boolean'
  )
}

export function readSettings(): LocalRead<Settings> {
  return readLocal(settingsKey, defaults, isSettings)
}

export function saveSettings(settings: Settings): boolean {
  return isSettings(settings) && writeLocal(settingsKey, settings)
}
