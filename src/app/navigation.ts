import { useEffect, useState } from 'react'
import { Gamepad2, Settings, Trophy } from 'lucide-react'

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

export const gameRoutes = {
  'reaction-test': reactionRoute,
  'precision-tap': precisionRoute,
  'memory-flash': memoryRoute,
} as const

function currentRoute() {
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
