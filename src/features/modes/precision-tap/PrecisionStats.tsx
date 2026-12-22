import { Crosshair, Flame, Percent, XCircle } from 'lucide-react'
import type { scorePrecision } from './scoring'

interface StatsProps {
  stats: ReturnType<typeof scorePrecision>
  final?: boolean
}

export function PrecisionStats({ stats, final }: StatsProps) {
  return (
    <dl className="tap-stats" aria-label={final ? 'Run statistics' : 'Live statistics'}>
      <div>
        <dt><Crosshair size={16} aria-hidden="true" /> Hits</dt>
        <dd>{stats.hits}</dd>
      </div>
      <div>
        <dt><XCircle size={16} aria-hidden="true" /> Misses</dt>
        <dd>{stats.misses}</dd>
      </div>
      <div>
        <dt><Percent size={16} aria-hidden="true" /> Accuracy</dt>
        <dd>{stats.accuracy === null ? '—' : stats.accuracy + '%'}</dd>
      </div>
      <div>
        <dt><Flame size={16} aria-hidden="true" /> {final ? 'Best streak' : 'Streak'}</dt>
        <dd>{final ? stats.bestStreak : stats.streak}</dd>
      </div>
    </dl>
  )
}
