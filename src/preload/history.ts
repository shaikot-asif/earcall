import { contextBridge, ipcRenderer } from 'electron'
import { HISTORY_CHANNELS, type HistoryBridge } from '../shared/history'

const bridge: HistoryBridge = {
  load: () => ipcRenderer.invoke(HISTORY_CHANNELS.load),
  markSeen: (key) => ipcRenderer.invoke(HISTORY_CHANNELS.markSeen, key),
  onChanged: (handler) => {
    ipcRenderer.on(HISTORY_CHANNELS.changed, () => handler())
  }
}

contextBridge.exposeInMainWorld('assistantHistory', bridge)
