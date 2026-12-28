import { contextBridge, ipcRenderer } from 'electron'
import { SETTINGS_CHANNELS, type SettingsBridge } from '../shared/settings'

const bridge: SettingsBridge = {
  get: () => ipcRenderer.invoke(SETTINGS_CHANNELS.get),
  save: (settings) => ipcRenderer.invoke(SETTINGS_CHANNELS.save, settings),
  preview: (kind) => ipcRenderer.invoke(SETTINGS_CHANNELS.preview, kind),
  connection: () => ipcRenderer.invoke(SETTINGS_CHANNELS.connection),
  connect: () => ipcRenderer.invoke(SETTINGS_CHANNELS.connect),
  disconnect: () => ipcRenderer.invoke(SETTINGS_CHANNELS.disconnect)
}

contextBridge.exposeInMainWorld('assistantSettings', bridge)
