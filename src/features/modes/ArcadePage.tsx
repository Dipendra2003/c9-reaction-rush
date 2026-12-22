import { useState } from 'react'
import { ArrowUpRight, CircleHelp, Play } from 'lucide-react'
import { motion } from 'framer-motion'
import { eventRoute, gameRoutes } from '../../app/navigation'
import { Dialog } from '../../components/Dialog'
import { modeIds } from '../../game/engine'
import { modes } from './catalog'
import racer from './racer.svg'

export function ArcadePage({ onFeedback }: { onFeedback: () => void }) {
  const [showHelp, setShowHelp] = useState(false)

  function openGuide() {
    onFeedback()
    setShowHelp(true)
  }

  return (
    <>
      <section className="hero" aria-labelledby="title">
        <div className="shell hero-inner">
          <img className="racer" alt="" src={racer} fetchPriority="high" />
          <div className="hero-copy">
            <p className="eyebrow"><span aria-hidden="true" className="slashes" /> Esports arcade</p>
            <h1 className="display" id="title">
              Reaction <span>Rush<i aria-hidden="true" /></span>
            </h1>
            <p className="tagline">Train your reflexes, precision, and memory.</p>
            <a className="action event-launch" href={eventRoute.href} onClick={onFeedback}>
              <Play size={18} fill="currentColor" aria-hidden="true" /> Play Event Challenge
            </a>
          </div>
        </div>
      </section>
      <section className="shell modes" aria-labelledby="modes">
        <div className="section-header flex items-center justify-between gap-4">
          <h2 className="display" id="modes">Game modes</h2>
          <span aria-hidden="true" className="rule" />
          <button aria-haspopup="dialog" onClick={openGuide} className="help flex items-center gap-2">
            <CircleHelp size={17} aria-hidden="true" /> How to play
          </button>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {modeIds.map((id, index) => {
            const mode = modes[id]
            return (
              <motion.a
                key={id}
                className="mode-card"
                data-mode={id}
                href={gameRoutes[id].href}
                aria-label={'Play ' + mode.name}
                aria-describedby={id + '-status'}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: 0.16 }}
                onClick={onFeedback}
              >
                <img className="mode-art" src={mode.artwork} alt="" />
                <span className="mode-number" aria-hidden="true">0{index + 1}</span>
                <span className="mode-copy">
                  <span className="display">{mode.name}</span>
                  <span className="mode-description">{mode.description}</span>
                </span>
                <span className="mode-state flex items-center justify-between">
                  <span id={id + '-status'} className="flex items-center gap-2">
                    <Play size={15} fill="currentColor" aria-hidden="true" /> Play now
                  </span>
                  <ArrowUpRight size={20} aria-hidden="true" />
                </span>
              </motion.a>
            )
          })}
        </div>
      </section>
      {showHelp && (
        <Dialog title="How to play" onDismiss={() => setShowHelp(false)}>
          <p className="text-muted mt-4">
            Choose Event Challenge to play all three games in order for up to 9,000 points,
            or choose a single game to practice. Scores stay on this device.
          </p>
          {modeIds.map((id) => (
            <section key={id} className="guide-row mt-4">
              <h3 className="font-bold">{modes[id].name}</h3>
              <p className="text-muted mt-1">{modes[id].guide}</p>
            </section>
          ))}
        </Dialog>
      )}
    </>
  )
}
