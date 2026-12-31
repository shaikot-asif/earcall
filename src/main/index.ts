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
import { startOnFreePort, type EventServer } from './server/server'
import { handleSettings } from './settings-ipc'
import { createClaudeSetup } from './setup/claude'
import { createCodexSetup } from './setup/codex'
import { getStartup, setStartup, startedAtLogin } from './startup'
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
  const settings = openSettings()
  const { token } = settings
  const speaker = await createSpeaker()
  const speak = (text: string): void => {
    const { uri, rate, pauseMedia } = settings.get().voice
    speaker.speak({ text, voiceUri: uri, rate }, pauseMedia)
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
  let port = settings.port
  try {
    server = await startOnFreePort({ port, token, onEvent })
    port = server.port
    status = `Listening on port ${port}`
  } catch (error) {
    status = 'Could not start the local server'
    console.error('[server] failed to start:', error)
    notify('EarCall cannot receive alerts', status)
  }

  const claude = createClaudeSetup({ port, token })
  const codex = createCodexSetup({
    port,
    token,
    scriptDir: app.getPath('userData'),
    approved: settings.codexApproved
  })
  if (port !== settings.port) {
    settings.savePort(port)
    // Claude's hooks hold the port, so point them at the new one if they were connected.
    if ((await claude.status()).state === 'outdated') await claude.connect()
  }
  codex.refresh().catch((error: unknown) => console.error('[setup] could not update Codex:', error))
  handleSettings(settings, { claude, codex }, speak)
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

  // On by default once installed. After that, the choice in Settings stands.
  if (getStartup().available && settings.isFirst('startupChosen')) setStartup(true)

  // Stay in the tray when the computer starts the app. Otherwise show that it is running.
  if (startedAtLogin()) return
  appWindow.open(settings.isFirst('welcomeShown') ? 'welcome' : 'history')
}

/** Run by the Windows uninstaller. Settings and history are kept. */
async function uninstall(): Promise<void> {
  const options = { port: 0, token: '' }
  await createClaudeSetup(options).disconnect()
  const approved = { get: () => false, set: () => {} }
  await createCodexSetup({ ...options, scriptDir: app.getPath('userData'), approved }).disconnect()
  setStartup(false)
}

// Windows needs an app ID to show notifications, and names the startup entry after it. Unpackaged apps
// use the exe path.
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? 'com.shaikot-asif.earcall' : process.execPath)
}

if (process.argv.includes('--uninstall')) {
  uninstall().finally(() => app.exit())
} else if (app.requestSingleInstanceLock()) {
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
