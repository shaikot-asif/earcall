import { contextBridge, ipcRenderer } from 'electron'
import { HISTORY_CHANNELS, type HistoryBridge } from '../shared/history'
import { SETTINGS_CHANNELS, type SettingsBridge } from '../shared/settings'

const history: HistoryBridge = {
  load: () => ipcRenderer.invoke(HISTORY_CHANNELS.load),
  markSeen: (key) => ipcRenderer.invoke(HISTORY_CHANNELS.markSeen, key),
  onChanged: (handler) => {
    ipcRenderer.on(HISTORY_CHANNELS.changed, () => handler())
  }
}

contextBridge.exposeInMainWorld('earcallHistory', history)

const settings: SettingsBridge = {
  canPauseMedia: process.platform === 'win32',
  get: () => ipcRenderer.invoke(SETTINGS_CHANNELS.get),
  save: (settings) => ipcRenderer.invoke(SETTINGS_CHANNELS.save, settings),
  preview: (kind) => ipcRenderer.invoke(SETTINGS_CHANNELS.preview, kind),
  connection: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.connection, agent),
  connect: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.connect, agent),
  disconnect: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.disconnect, agent),
  approveCodex: () => ipcRenderer.invoke(SETTINGS_CHANNELS.approveCodex),
  startup: () => ipcRenderer.invoke(SETTINGS_CHANNELS.startup),
  setStartup: (enabled) => ipcRenderer.invoke(SETTINGS_CHANNELS.setStartup, enabled),
  onConnectionChanged: (handler) => {
    const listener = (): void => handler()
    ipcRenderer.on(SETTINGS_CHANNELS.connectionChanged, listener)
    return () => ipcRenderer.off(SETTINGS_CHANNELS.connectionChanged, listener)
  }
}

contextBridge.exposeInMainWorld('earcallSettings', settings)
