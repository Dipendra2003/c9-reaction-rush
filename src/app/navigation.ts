import { useEffect, useState } from 'react'
import { Gamepad2, Settings, Trophy } from 'lucide-react'
import { modeIds, type RankingId } from '../game/engine'

const leaderboardRoute = {
  href: '#/leaderboard', label: 'Leaderboard', icon: Trophy, initialMode: 'reaction-test',
} as const

export const routes = [
  { href: '#/', label: 'Arcade', icon: Gamepad2 },
  leaderboardRoute,
  { href: '#/settings', label: 'Settings', icon: Settings },
] as const

export const reactionRoute = { href: '#/reaction-test', label: 'Reaction Test' } as const
export const precisionRoute = { href: '#/precision-tap', label: 'Precision Tap' } as const
export const memoryRoute = { href: '#/memory-flash', label: 'Memory Flash' } as const
export const eventRoute = { href: '#/event-challenge', label: 'Event Challenge' } as const
export const eventScoresHref = '#/leaderboard?mode=event-challenge'
export const precisionScoresHref = '#/leaderboard?mode=precision-tap'
export const memoryScoresHref = '#/leaderboard?mode=memory-flash'

export function leaderboardHref(mode: RankingId) {
  switch (mode) {
    case 'event-challenge': return eventScoresHref
    case 'precision-tap': return precisionScoresHref
    case 'memory-flash': return memoryScoresHref
    case 'reaction-test': return leaderboardRoute.href
  }
}

export function historicalResultHref(mode: RankingId, attemptId: string) {
  return `#/results/${encodeURIComponent(mode)}/${encodeURIComponent(attemptId)}`
}

type HistoricalResultRoute = Readonly<{
  href: string
  label: string
  resultMode: RankingId
  attemptId: string
}>

export const gameRoutes = {
  'reaction-test': reactionRoute,
  'precision-tap': precisionRoute,
  'memory-flash': memoryRoute,
} as const

function currentRoute() {
  const historical = window.location.hash.match(/^#\/results\/([^/]+)\/([^/]+)$/)
  if (historical) {
    try {
      const mode = decodeURIComponent(historical[1]!)
      const attemptId = decodeURIComponent(historical[2]!)
      if ((mode === 'event-challenge' || modeIds.includes(mode as typeof modeIds[number])) && attemptId.trim()) {
        return {
          href: window.location.hash,
          label: 'Previous result',
          resultMode: mode as RankingId,
          attemptId,
        } satisfies HistoricalResultRoute
      }
    } catch {
      // Malformed percent-encoding is treated as an unknown route.
    }
  }
  if (window.location.hash === eventRoute.href) return eventRoute
  if (window.location.hash === eventScoresHref) {
    return { ...leaderboardRoute, initialMode: 'event-challenge' } as const
  }
  if (window.location.hash === memoryScoresHref) {
    return { ...leaderboardRoute, initialMode: 'memory-flash' } as const
  }
  if (window.location.hash === precisionScoresHref) {
    return { ...leaderboardRoute, initialMode: 'precision-tap' } as const
  }
  return [...routes, ...Object.values(gameRoutes)].find(({ href }) => href === window.location.hash) ?? routes[0]
}

export function useRoute() {
  const [route, setRoute] = useState(currentRoute)

  useEffect(() => {
    function navigate() {
      setRoute(currentRoute())
      document.getElementById('main')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    document.title = route.label + ' · C9 Reaction Rush'
  }, [route])

  return route
}
