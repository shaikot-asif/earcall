import { app, ipcMain, nativeTheme, shell } from 'electron'
import { AGENT_NAMES } from '../shared/agents'
import type { Agent } from '../shared/events'
import { fillMessage, MESSAGE_KINDS, SETTINGS_CHANNELS, type MessageKind, type Startup } from '../shared/settings'
import type { AgentSetup } from './setup/hooks-file'
import type { SettingsStore } from './storage/settings'

/** The Hooks page in the Codex extension's settings. Not documented, so it may change. */
const CODEX_HOOKS_PAGE = 'vscode://openai.chatgpt/settings/hooks-settings'

/** Answers the Settings window. */
export function handleSettings(
  store: SettingsStore,
  setups: Record<Agent, AgentSetup>,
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
  ipcMain.handle(SETTINGS_CHANNELS.connection, (_event, agent: Agent) => setups[agent].status())
  ipcMain.handle(SETTINGS_CHANNELS.connect, (_event, agent: Agent) => setups[agent].connect())
  ipcMain.handle(SETTINGS_CHANNELS.disconnect, (_event, agent: Agent) => setups[agent].disconnect())
  const startup = (): Startup => ({
    enabled: app.isPackaged && app.getLoginItemSettings().openAtLogin,
    available: app.isPackaged
  })
  ipcMain.handle(SETTINGS_CHANNELS.startup, startup)
  ipcMain.handle(SETTINGS_CHANNELS.setStartup, (_event, enabled: unknown) => {
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: enabled === true })
    return startup()
  })
  ipcMain.handle(SETTINGS_CHANNELS.approveCodex, () =>
    shell.openExternal(CODEX_HOOKS_PAGE).then(
      () => true,
      (error: unknown) => {
        console.error('[setup] could not open VS Code:', error)
        return false
      }
    )
  )
}
