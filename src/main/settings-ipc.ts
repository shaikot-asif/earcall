import { ipcMain, nativeTheme } from 'electron'
import { AGENT_NAMES } from '../shared/agents'
import { fillMessage, MESSAGE_KINDS, SETTINGS_CHANNELS, type MessageKind } from '../shared/settings'
import type { ClaudeSetup } from './setup/claude'
import type { SettingsStore } from './storage/settings'

/** Answers the Settings window. */
export function handleSettings(
  store: SettingsStore,
  claude: ClaudeSetup,
  speak: (text: string) => void
): void {
  // The pages and the title bars follow this.
  const applyTheme = (): void => {
    nativeTheme.themeSource = store.get().theme
  }
  applyTheme()
  ipcMain.handle(SETTINGS_CHANNELS.get, () => store.get())
  ipcMain.handle(SETTINGS_CHANNELS.save, (_event, settings: unknown) => {
    store.save(settings)
    applyTheme()
  })
  ipcMain.handle(SETTINGS_CHANNELS.preview, (_event, kind: MessageKind) => {
    if (!MESSAGE_KINDS.includes(kind)) return
    speak(fillMessage(store.get(), kind, { agent: AGENT_NAMES.claude, project: 'my app' }))
  })
  ipcMain.handle(SETTINGS_CHANNELS.connection, () => claude.status())
  ipcMain.handle(SETTINGS_CHANNELS.connect, () => claude.connect())
  ipcMain.handle(SETTINGS_CHANNELS.disconnect, () => claude.disconnect())
}
