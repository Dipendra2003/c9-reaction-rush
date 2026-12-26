import { MotionConfig } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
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
import { acquireGameplayLock, releaseGameplayLock, withExclusiveGameplayLock } from '../offline/gameplay-coordination'
import { CLIENT_ACTIVITY_REQUEST_MESSAGE, CLIENT_ACTIVITY_RESPONSE_MESSAGE } from '../offline/protocol'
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
  const [coordinationMessage, setCoordinationMessage] = useState('')
  const gameplayActiveRef = useRef(false)
  const reloadStarted = useRef(false)

  useEffect(() => {
    const unsubscribe = subscribeOfflineLifecycle((nextState) => {
      setOfflineLifecycle(nextState)
      if (nextState.updateWaiting) {
        setUpdateStatus((current) => current === 'stale-worker' ? 'idle' : current)
      }
    })
    const serviceWorker = 'serviceWorker' in navigator ? navigator.serviceWorker : null
    const replyToActivityCheck = (event: MessageEvent<unknown>) => {
      const { data } = event
      if (
        typeof data !== 'object' || data === null || !('type' in data) ||
        data.type !== CLIENT_ACTIVITY_REQUEST_MESSAGE || !('requestId' in data) ||
        typeof data.requestId !== 'string'
      ) return
      event.ports[0]?.postMessage({
        type: CLIENT_ACTIVITY_RESPONSE_MESSAGE,
        requestId: data.requestId,
        active: gameplayActiveRef.current,
      })
    }
    serviceWorker?.addEventListener('message', replyToActivityCheck)
    if (import.meta.env.PROD) void registerOffline().then(setOfflineReady)
    return () => {
      unsubscribe()
      serviceWorker?.removeEventListener('message', replyToActivityCheck)
      releaseGameplayLock()
    }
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

  const onGameplayActiveChange = useCallback((active: boolean) => {
    gameplayActiveRef.current = active
    setGameplayActive(active)
    setCoordinationMessage('')
    if (!active) releaseGameplayLock()
  }, [])

  const onGameplayStart = useCallback(async () => {
    const acquired = await acquireGameplayLock()
    if (!acquired) {
      setCoordinationMessage('A version update is being applied in another tab, or safe cross-tab coordination is unavailable. Wait and try starting again.')
      return false
    }
    gameplayActiveRef.current = true
    setGameplayActive(true)
    setCoordinationMessage('')
    return true
  }, [])

  async function updateNow() {
    if (gameplayActive || !offlineLifecycle.updateWaiting || ['requested', 'checking', 'activating'].includes(updateStatus)) return
    setUpdateStatus('requested')
    try {
      const result = await withExclusiveGameplayLock(() => activateWaitingUpdate(setUpdateStatus))
      if (!result.acquired) {
        setUpdateStatus(result.reason === 'busy' ? 'blocked-gameplay' : 'communication-failure')
        return
      }
      setUpdateStatus(result.value)
    } catch {
      setUpdateStatus('communication-failure')
    }
  }

  const showUpdateNotice = !updateDismissed && (
    offlineLifecycle.updateWaiting || updateStatus !== 'idle'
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
        {coordinationMessage && <p role="status" className="storage-notice">{coordinationMessage}</p>}
        <main id="main" tabIndex={-1}>
          {'resultMode' in route ? (
            <Suspense fallback={<p role="status" className="shell py-16">Loading saved result…</p>}>
              <HistoricalResultsPage mode={route.resultMode} attemptId={route.attemptId ?? ''} />
            </Suspense>
          ) : route.href === '#/settings' ? (
            <SettingsPage
              settings={settings}
              onChange={changeSettings}
              offlineReady={offlineReady}
              offlineLifecycle={offlineLifecycle}
            />
          ) : route.href === '#/leaderboard' ? (
            <LeaderboardPage key={route.initialMode} initialMode={route.initialMode} />
          ) : route === eventRoute ? (
            <EventPage onFeedback={feedback} onGameplayStart={onGameplayStart} onGameplayActiveChange={onGameplayActiveChange} />
          ) : route === reactionRoute ? (
            <ReactionTestPage onFeedback={feedback} onGameplayStart={onGameplayStart} onGameplayActiveChange={onGameplayActiveChange} />
          ) : route === precisionRoute ? (
            <PrecisionTapPage onFeedback={feedback} onGameplayStart={onGameplayStart} onGameplayActiveChange={onGameplayActiveChange} />
          ) : route === memoryRoute ? (
            <MemoryFlashPage onFeedback={feedback} onGameplayStart={onGameplayStart} onGameplayActiveChange={onGameplayActiveChange} />
          ) : (
            <ArcadePage onFeedback={feedback} />
          )}
        </main>
      </div>
    </MotionConfig>
  )
}
