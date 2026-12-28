import type { VoiceBridge } from '../shared/voice'

declare global {
  interface Window {
    voice: VoiceBridge
  }
}

// Chromium can drop an utterance's events if nothing references it.
const active = new Set<SpeechSynthesisUtterance>()

window.voice.onSpeak((text) => {
  const utterance = new SpeechSynthesisUtterance(text)
  active.add(utterance)
  utterance.onstart = () => window.voice.report({ state: 'started' })
  utterance.onend = () => {
    active.delete(utterance)
    window.voice.report({ state: 'finished' })
  }
  utterance.onerror = (event) => {
    active.delete(utterance)
    window.voice.report({ state: 'error', detail: event.error })
  }
  // Several alerts at once are queued and spoken in turn.
  speechSynthesis.speak(utterance)
})

window.voice.report({ state: 'ready' })
