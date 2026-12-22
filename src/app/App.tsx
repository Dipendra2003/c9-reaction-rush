import { MotionConfig } from 'framer-motion'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Header } from './Header'
import { eventRoute, memoryRoute, precisionRoute, reactionRoute, useRoute } from './navigation'
import { ArcadePage } from '../features/modes/ArcadePage'
import { LeaderboardPage } from '../features/leaderboard/LeaderboardPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { readSettings, saveSettings, type Settings } from '../features/settings/settings'
import { playFeedback } from '../services/audio'
import { registerOffline } from '../offline/register'

const ReactionTestPage = lazy(() => import('../features/modes/reaction-test/ReactionTestPage'))
const PrecisionTapPage = lazy(() => import('../features/modes/precision-tap/PrecisionTapPage'))
const MemoryFlashPage = lazy(() => import('../features/modes/memory-flash/MemoryFlashPage'))
const EventPage = lazy(() => import('../features/event/EventPage'))

export function App() {
  const route = useRoute()
  const [{ value: settings, error }, setPreferences] = useState(readSettings)
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null)

  useEffect(() => {
    if (import.meta.env.PROD) void registerOffline().then(setOfflineReady)
  }, [])

  function feedback() {
    if (settings.sound) void playFeedback()
  }

  function changeSettings(next: Settings) {
    setPreferences({ value: next, error: saveSettings(next) ? null : 'unavailable' })
    if (!settings.sound && next.sound) void playFeedback()
  }

  return (
    <MotionConfig reducedMotion={settings.reducedMotion ? 'always' : 'user'}>
      <div className="app" data-reduced-motion={settings.reducedMotion}>
        {route !== eventRoute && (
          <Header
            current={'icon' in route ? route.href : '#/'}
            sound={settings.sound}
            onToggleSound={() => changeSettings({ ...settings, sound: !settings.sound })}
          />
        )}
        {error && (
          <p role="status" className="storage-notice">
            {error === 'invalid'
              ? 'Saved settings could not be read. Using defaults until you change them.'
              : 'Settings are temporary while local storage is unavailable.'}
          </p>
        )}
        <main id="main" tabIndex={-1}>
          {route.href === '#/settings' ? (
            <SettingsPage settings={settings} onChange={changeSettings} offlineReady={offlineReady} />
          ) : route.href === '#/leaderboard' ? (
            <LeaderboardPage key={route.initialMode} initialMode={route.initialMode} />
          ) : route === eventRoute ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading Event Challenge…</p>}>
              <EventPage onFeedback={feedback} />
            </Suspense>
          ) : route === reactionRoute ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading Reaction Test…</p>}>
              <ReactionTestPage onFeedback={feedback} />
            </Suspense>
          ) : route === precisionRoute ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading Precision Tap…</p>}>
              <PrecisionTapPage onFeedback={feedback} />
            </Suspense>
          ) : route === memoryRoute ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading Memory Flash…</p>}>
              <MemoryFlashPage onFeedback={feedback} />
            </Suspense>
          ) : (
            <ArcadePage onFeedback={feedback} />
          )}
        </main>
      </div>
    </MotionConfig>
  )
}
