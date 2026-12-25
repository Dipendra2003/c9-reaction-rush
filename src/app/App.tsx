import { MotionConfig } from 'framer-motion'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Header } from './Header'
import { eventRoute, memoryRoute, precisionRoute, reactionRoute, useRoute } from './navigation'
import { ArcadePage } from '../features/modes/ArcadePage'
import ReactionTestPage from '../features/modes/reaction-test/ReactionTestPage'
import PrecisionTapPage from '../features/modes/precision-tap/PrecisionTapPage'
import MemoryFlashPage from '../features/modes/memory-flash/MemoryFlashPage'
import EventPage from '../features/event/EventPage'
import { LeaderboardPage } from '../features/leaderboard/LeaderboardPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { readSettings, saveSettings, type Settings } from '../features/settings/settings'
import { playFeedback } from '../services/audio'
import { activateWaitingUpdate, getOfflineLifecycleState, registerOffline, subscribeOfflineLifecycle } from '../offline/register'
import { OfflineUpdateNotice, type OfflineUpdateNoticeStatus } from '../components/OfflineUpdateNotice'

const HistoricalResultsPage = lazy(() => import('../features/leaderboard/HistoricalResultsPage'))

function reloadCurrentPage() {
  window.location.reload()
}

export function App({ reload = reloadCurrentPage }: { reload?: () => void } = {}) {
  const route = useRoute()
  const [{ value: settings, error }, setPreferences] = useState(readSettings)
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null)
  const [offlineLifecycle, setOfflineLifecycle] = useState(getOfflineLifecycleState)
  const [gameplayActive, setGameplayActive] = useState(false)
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<OfflineUpdateNoticeStatus>('idle')
  const reloadStarted = useRef(false)

  useEffect(() => {
    const unsubscribe = subscribeOfflineLifecycle(setOfflineLifecycle)
    if (import.meta.env.PROD) void registerOffline().then(setOfflineReady)
    return unsubscribe
  }, [])

  useLayoutEffect(() => {
    if (updateStatus !== 'activated' || gameplayActive || reloadStarted.current) return
    reloadStarted.current = true
    reload()
  }, [gameplayActive, reload, updateStatus])

  function feedback() {
    if (settings.sound) void playFeedback()
  }

  function changeSettings(next: Settings) {
    setPreferences({ value: next, error: saveSettings(next) ? null : 'unavailable' })
    if (!settings.sound && next.sound) void playFeedback()
  }

  async function updateNow() {
    if (gameplayActive || !offlineLifecycle.updateWaiting || updateStatus === 'activating') return
    setUpdateStatus('activating')
    try {
      setUpdateStatus(await activateWaitingUpdate() ? 'activated' : 'error')
    } catch {
      setUpdateStatus('error')
    }
  }

  const showUpdateNotice = !updateDismissed && (
    offlineLifecycle.updateWaiting || updateStatus === 'activating' || updateStatus === 'activated' || updateStatus === 'error'
  )

  return (
    <MotionConfig reducedMotion={settings.reducedMotion ? 'always' : 'user'}>
      <div
        className="app"
        data-reduced-motion={settings.reducedMotion}
        data-offline-registration={offlineLifecycle.registration}
        data-offline-update-waiting={offlineLifecycle.updateWaiting ? 'true' : undefined}
      >
        {showUpdateNotice && (
          <OfflineUpdateNotice
            gameplayActive={gameplayActive}
            status={updateStatus}
            updateWaiting={offlineLifecycle.updateWaiting}
            onLater={() => setUpdateDismissed(true)}
            onUpdateNow={() => { void updateNow() }}
          />
        )}
        {route !== eventRoute && (
          <Header
            current={'icon' in route ? route.href : 'resultMode' in route ? '#/leaderboard' : '#/'}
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
          {'resultMode' in route ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading saved result…</p>}>
              <HistoricalResultsPage mode={route.resultMode} attemptId={route.attemptId ?? ''} />
            </Suspense>
          ) : route.href === '#/settings' ? (
            <SettingsPage settings={settings} onChange={changeSettings} offlineReady={offlineReady} />
          ) : route.href === '#/leaderboard' ? (
            <LeaderboardPage key={route.initialMode} initialMode={route.initialMode} />
          ) : route === eventRoute ? (
            <EventPage onFeedback={feedback} onGameplayActiveChange={setGameplayActive} />
          ) : route === reactionRoute ? (
            <ReactionTestPage onFeedback={feedback} onGameplayActiveChange={setGameplayActive} />
          ) : route === precisionRoute ? (
            <PrecisionTapPage onFeedback={feedback} onGameplayActiveChange={setGameplayActive} />
          ) : route === memoryRoute ? (
            <MemoryFlashPage onFeedback={feedback} onGameplayActiveChange={setGameplayActive} />
          ) : (
            <ArcadePage onFeedback={feedback} />
          )}
        </main>
      </div>
    </MotionConfig>
  )
}
