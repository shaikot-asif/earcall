import { join } from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import { VOICE_CHANNELS, type SpeechRequest, type VoiceStatus } from '../../shared/voice'
import { loadPage } from '../load-page'
import { pauseMedia } from './media'
import { createSpeechQueue } from './speech-queue'

export interface Speaker {
  /** Can pause music and videos first, and play them again afterwards. */
  speak(request: SpeechRequest, pauseFirst: boolean): void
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

  const usable = (): boolean => !window.isDestroyed() && !window.webContents.isCrashed()
  const queue = createSpeechQueue((request) => {
    if (usable()) window.webContents.send(VOICE_CHANNELS.speak, request)
    else queue.reset()
  }, pauseMedia)
  window.webContents.on('render-process-gone', () => queue.reset())

  ipcMain.on(VOICE_CHANNELS.status, (event, status: VoiceStatus) => {
    if (event.sender !== window.webContents) return
    const line = `[voice] ${status.state}${status.detail ? `: ${status.detail}` : ''}`
    if (status.state === 'error') console.error(line)
    else console.log(line)
    if (status.state === 'finished' || status.state === 'error') queue.finished()
  })

  await loadPage(window, 'voice.html')

  return {
    speak: (request, pauseFirst) => {
      if (usable()) queue.speak(request, pauseFirst)
    }
  }
}
