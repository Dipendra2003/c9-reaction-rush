let context: AudioContext | undefined

/** Call during a user gesture when sound is enabled. Audio is optional. */
export async function playFeedback(): Promise<boolean> {
  try {
    if (!context || context.state === 'closed') context = new AudioContext()
    if (context.state === 'suspended') await context.resume()

    const tone = context.createOscillator()
    const volume = context.createGain()
    const now = context.currentTime
    tone.frequency.setValueAtTime(660, now)
    tone.frequency.exponentialRampToValueAtTime(990, now + 0.06)
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(0.05, now + 0.005)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.08)
    tone.connect(volume).connect(context.destination)
    tone.onended = () => {
      tone.disconnect()
      volume.disconnect()
    }
    tone.start(now)
    tone.stop(now + 0.09)
    return true
  } catch {
    return false
  }
}
