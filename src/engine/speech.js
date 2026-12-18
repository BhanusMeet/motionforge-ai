/** Thin wrappers over browser audio. All are silent no-ops where unsupported. */

export const speechSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

/** interrupt: cut off whatever is being said. Otherwise the text waits its turn. */
export function speak(text, { interrupt = true } = {}) {
  if (!speechSupported()) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  if (interrupt) window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel()
}

let audio = null

/** Short tone, for the countdown and for getting into position. */
export function beep({ frequency = 660, duration = 0.12 } = {}) {
  const Ctx = window.AudioContext ?? window.webkitAudioContext
  if (!Ctx) return
  audio ??= new Ctx()
  audio.resume().catch(() => {})
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0.2, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration)
  osc.connect(gain).connect(audio.destination)
  osc.start()
  osc.stop(audio.currentTime + duration)
}
