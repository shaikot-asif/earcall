import { join } from 'node:path'
import { app, ipcMain, type Tray } from 'electron'
import type { AgentEvent } from '../shared/events'
import { HISTORY_CHANNELS, type HistoryData } from '../shared/history'
import { projectKey } from '../shared/project'
import { SETTINGS_CHANNELS } from '../shared/settings'
import { readClaudeUsage } from './agents/claude/usage'
import { notify } from './alerts/notifier'
import { openInEditor } from './alerts/open-project'
import { createSpeaker } from './alerts/speaker'
import { createAppWindow } from './app-window'
import { createEventHandler } from './event-handler'
import { startEventServer, type EventServer } from './server/server'
import { handleSettings } from './settings-ipc'
import { createClaudeSetup } from './setup/claude'
import { createCodexSetup } from './setup/codex'
import { openHistory } from './storage/history'
import { copyOldData } from './storage/old-data'
import { openSeen } from './storage/seen'
import { openSettings } from './storage/settings'
import { createTray } from './tray'

// Keeps the tray icon from being garbage collected.
let tray: Tray | undefined
let server: EventServer | undefined

async function main(): Promise<void> {
  await app.whenReady()
  app.dock?.hide()
  // Windows shows no notifications without an app ID. Unpackaged apps use the exe path.
  if (process.platform === 'win32') {
    app.setAppUserModelId(app.isPackaged ? 'com.shaikot-asif.earcall' : process.execPath)
  }

  await copyOldData(join(app.getPath('appData'), 'assistant'), app.getPath('userData'))
  const settings = openSettings()
  const { port, token } = settings
  const speaker = await createSpeaker()
  const speak = (text: string): void => {
    const { uri, rate } = settings.get().voice
    speaker.speak({ text, voiceUri: uri, rate })
  }

  const history = openHistory(join(app.getPath('userData'), 'history.jsonl'))
  const seen = openSeen()
  const appWindow = createAppWindow()
  const markSeen = (key?: string): void => {
    seen.mark(key)
    appWindow.send(HISTORY_CHANNELS.changed)
  }
  ipcMain.handle(
    HISTORY_CHANNELS.load,
    async (): Promise<HistoryData> => ({ entries: await history.list(), seen: seen.get() })
  )
  ipcMain.handle(HISTORY_CHANNELS.markSeen, (_event, key?: string) => markSeen(key))

  const codex = createCodexSetup({ port, token, scriptDir: app.getPath('userData'), approved: settings.codexApproved })
  codex.refresh().catch((error: unknown) => console.error('[setup] could not update Codex:', error))
  handleSettings(settings, { claude: createClaudeSetup({ port, token }), codex }, speak)
  app.on('second-instance', () => appWindow.open('history'))

  const handle = createEventHandler({
    settings: settings.get,
    speak,
    notify: (title, body, projectDir) =>
      notify(title, body, () => {
        markSeen(projectKey(projectDir))
        void openInEditor(projectDir)
      }),
    readUsage: readClaudeUsage,
    addHistory: async (entry) => {
      await history.add(entry)
      appWindow.send(HISTORY_CHANNELS.changed)
    }
  })
  const onEvent = (event: AgentEvent): void => {
    console.log(`[event] ${event.agent} ${event.type}`)
    // Codex only runs approved hooks, so a real message proves they are.
    if (event.agent === 'codex' && !event.isTest && !settings.codexApproved.get()) {
      settings.codexApproved.set(true)
      appWindow.send(SETTINGS_CHANNELS.connectionChanged)
    }
    handle(event).catch((error: unknown) => console.error('[event] failed:', error))
  }

  let status: string
  try {
    server = await startEventServer({ port, token, onEvent })
    status = `Listening on port ${server.port}`
  } catch (error) {
    const inUse = (error as NodeJS.ErrnoException).code === 'EADDRINUSE'
    status = inUse ? `Port ${port} is already in use` : 'Could not start the local server'
    console.error('[server] failed to start:', error)
    notify('EarCall cannot receive alerts', status)
  }
  console.log(`[app] ${status}`)

  tray = createTray({
    status,
    onOpenHistory: () => appWindow.open('history'),
    onOpenSettings: () => appWindow.open('settings'),
    onTestAlert: () => {
      speak('Boss, this is a test alert.')
      notify('Test alert', 'EarCall can reach you.')
    }
  })
}

if (app.requestSingleInstanceLock()) {
  app.on('will-quit', () => {
    void server?.close()
    tray?.destroy()
  })
  main().catch((error: unknown) => {
    console.error('[app] failed to start:', error)
    app.exit(1)
  })
} else {
  console.log('[app] already running')
  app.quit()
}
