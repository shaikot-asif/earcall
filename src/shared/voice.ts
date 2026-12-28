export const VOICE_CHANNELS = { speak: 'voice:speak', status: 'voice:status' } as const

export interface SpeechRequest {
  text: string
  /** A system voice, or an empty string for the default one. */
  voiceUri: string
  rate: number
}

export interface VoiceStatus {
  state: 'ready' | 'started' | 'finished' | 'error'
  detail?: string
}

export interface VoiceBridge {
  onSpeak(handler: (request: SpeechRequest) => void): void
  report(status: VoiceStatus): void
}
