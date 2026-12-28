export const VOICE_CHANNELS = { speak: 'voice:speak', status: 'voice:status' } as const

export interface VoiceStatus {
  state: 'ready' | 'started' | 'finished' | 'error'
  detail?: string
}

export interface VoiceBridge {
  onSpeak(handler: (text: string) => void): void
  report(status: VoiceStatus): void
}
