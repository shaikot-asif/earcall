import { join } from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import { VOICE_CHANNELS, type SpeechRequest, type VoiceStatus } from '../../shared/voice'
import { loadPage } from '../load-page'

export interface Speaker {
  speak(request: SpeechRequest): void
}

/** Speaks through the system voices, using a hidden window's Web Speech API. */
export async function createSpeaker(): Promise<Speaker> {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/voice.cjs'),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })

  ipcMain.on(VOICE_CHANNELS.status, (event, status: VoiceStatus) => {
    if (event.sender !== window.webContents) return
    const line = `[voice] ${status.state}${status.detail ? `: ${status.detail}` : ''}`
    if (status.state === 'error') console.error(line)
    else console.log(line)
  })

  await loadPage(window, 'voice.html')

  return {
    speak: (request) => {
      if (!window.isDestroyed()) window.webContents.send(VOICE_CHANNELS.speak, request)
    }
  }
}
