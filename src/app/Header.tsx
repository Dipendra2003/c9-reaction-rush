import { Volume2, VolumeX } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { routes } from './navigation'
import { APP_VERSION } from './buildInfo'

function subscribe(listener: () => void) {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

interface HeaderProps {
  current: string
  sound: boolean
  onToggleSound: () => void
}

export function Header({ current, sound, onToggleSound }: HeaderProps) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const SoundIcon = sound ? Volume2 : VolumeX
  const soundLabel = sound ? 'Mute sound' : 'Enable sound'

  return (
    <header className="site-header">
      <div className="shell header-row">
        <a className="brand" href="#/" aria-label="C9 Reaction Rush home">
          <img width="34" height="34" src={import.meta.env.BASE_URL + 'icons/bolt.svg'} alt="" />
          <span className="display">C9 <span className="text-accent">Rush</span></span>
          <span className="release-version" aria-label={`Version ${APP_VERSION}`}>{APP_VERSION}</span>
        </a>
        <nav className="nav flex" aria-label="Main">
          {routes.map(({ href, label, icon: Icon }) => (
            <a key={href} href={href} aria-current={current === href ? 'page' : undefined}>
              <Icon size={19} aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
        <div className="utilities flex items-center justify-end">
          <span className="connection" role="status" data-online={online}>
            {online ? 'Online' : 'Offline'}
          </span>
          <button className="icon-button" aria-label={soundLabel} title={soundLabel} onClick={onToggleSound}>
            <SoundIcon size={19} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  )
}
