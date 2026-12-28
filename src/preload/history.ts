import { contextBridge, ipcRenderer } from 'electron'
import { HISTORY_CHANNELS, type HistoryBridge, type HistoryEntry } from '../shared/history'

const bridge: HistoryBridge = {
  list: () => ipcRenderer.invoke(HISTORY_CHANNELS.list) as Promise<HistoryEntry[]>,
  onAdded: (handler) => {
    ipcRenderer.on(HISTORY_CHANNELS.added, (_event, entry: HistoryEntry) => handler(entry))
  }
}

contextBridge.exposeInMainWorld('assistantHistory', bridge)
