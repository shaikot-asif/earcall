import { contextBridge, ipcRenderer } from 'electron'
import { VOICE_CHANNELS, type SpeechRequest, type VoiceBridge } from '../shared/voice'

const bridge: VoiceBridge = {
  onSpeak: (handler) => {
    ipcRenderer.on(VOICE_CHANNELS.speak, (_event, request: SpeechRequest) => handler(request))
  },
  report: (status) => ipcRenderer.send(VOICE_CHANNELS.status, status)
}

contextBridge.exposeInMainWorld('voice', bridge)
