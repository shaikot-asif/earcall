import { join } from 'node:path'
import { app, ipcMain, type Tray } from 'electron'
import type { AgentEvent } from '../shared/events'
import { HISTORY_CHANNELS, type HistoryData } from '../shared/history'
import { projectKey } from '../shared/project'
import { readClaudeUsage } from './agents/claude/usage'
import { notify } from './alerts/notifier'
import { openInEditor } from './alerts/open-project'
import { createSpeaker } from './alerts/speaker'
import { createEventHandler } from './event-handler'
import { createPageWindow } from './page-window'
import { startEventServer, type EventServer } from './server/server'
import { handleSettings } from './settings-ipc'
import { createClaudeSetup } from './setup/claude'
import { createCodexSetup } from './setup/codex'
import { openHistory } from './storage/history'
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
    app.setAppUserModelId(app.isPackaged ? 'com.shaikot-asif.assistant' : process.execPath)
  }

  const settings = openSettings()
  const { port, token } = settings
  const speaker = await createSpeaker()
  const speak = (text: string): void => {
    const { uri, rate } = settings.get().voice
    speaker.speak({ text, voiceUri: uri, rate })
  }

  const history = openHistory(join(app.getPath('userData'), 'history.jsonl'))
  const seen = openSeen()
  const historyWindow = createPageWindow('history', {
    width: 1000,
    height: 560,
    minWidth: 860,
    minHeight: 320
  })
  const markSeen = (key?: string): void => {
    seen.mark(key)
    historyWindow.send(HISTORY_CHANNELS.changed)
  }
  ipcMain.handle(
    HISTORY_CHANNELS.load,
    async (): Promise<HistoryData> => ({ entries: await history.list(), seen: seen.get() })
  )
  ipcMain.handle(HISTORY_CHANNELS.markSeen, (_event, key?: string) => markSeen(key))

  const settingsWindow = createPageWindow('settings', {
    width: 640,
    height: 760,
    minWidth: 420,
    minHeight: 320
  })
  const codex = createCodexSetup({ port, token, scriptDir: app.getPath('userData') })
  codex.refresh().catch((error: unknown) => console.error('[setup] could not update Codex:', error))
  handleSettings(settings, { claude: createClaudeSetup({ port, token }), codex }, speak)
  app.on('second-instance', () => historyWindow.open())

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
      historyWindow.send(HISTORY_CHANNELS.changed)
    }
  })
  const onEvent = (event: AgentEvent): void => {
    console.log(`[event] ${event.agent} ${event.type}`)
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
    notify('Assistant cannot receive alerts', status)
  }
  console.log(`[app] ${status}`)

  tray = createTray({
    status,
    onOpenHistory: historyWindow.open,
    onOpenSettings: settingsWindow.open,
    onTestAlert: () => {
      speak('Boss, this is a test alert.')
      notify('Test alert', 'Assistant can reach you.')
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
