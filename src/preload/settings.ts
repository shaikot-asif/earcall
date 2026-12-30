import { contextBridge, ipcRenderer } from 'electron'
import { SETTINGS_CHANNELS, type SettingsBridge } from '../shared/settings'

const bridge: SettingsBridge = {
  get: () => ipcRenderer.invoke(SETTINGS_CHANNELS.get),
  save: (settings) => ipcRenderer.invoke(SETTINGS_CHANNELS.save, settings),
  preview: (kind) => ipcRenderer.invoke(SETTINGS_CHANNELS.preview, kind),
  connection: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.connection, agent),
  connect: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.connect, agent),
  disconnect: (agent) => ipcRenderer.invoke(SETTINGS_CHANNELS.disconnect, agent)
}

contextBridge.exposeInMainWorld('assistantSettings', bridge)
