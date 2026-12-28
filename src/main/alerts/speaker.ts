import { join } from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import { VOICE_CHANNELS, type VoiceStatus } from '../../shared/voice'

export interface Speaker {
  speak(text: string): void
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

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) await window.loadURL(`${devUrl}/voice.html`)
  else await window.loadFile(join(import.meta.dirname, '../renderer/voice.html'))

  return {
    speak: (text) => {
      if (!window.isDestroyed()) window.webContents.send(VOICE_CHANNELS.speak, text)
    }
  }
}
