import type { VoiceBridge } from '../shared/voice'

declare global {
  interface Window {
    voice: VoiceBridge
  }
}

// Chromium can drop an utterance's events if nothing references it.
const active = new Set<SpeechSynthesisUtterance>()

window.voice.onSpeak(({ text, voiceUri, rate }) => {
  const utterance = new SpeechSynthesisUtterance(text)
  // A voice that has been uninstalled falls back to the default.
  const voice = speechSynthesis.getVoices().find(({ voiceURI }) => voiceURI === voiceUri)
  if (voice) utterance.voice = voice
  utterance.rate = rate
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

// The voice list loads in the background after the first request for it.
speechSynthesis.getVoices()
window.voice.report({ state: 'ready' })
