import { join } from 'node:path'
import { app, type Tray } from 'electron'
import type { AgentEvent } from '../shared/events'
import { readClaudeUsage } from './agents/claude/usage'
import { notify } from './alerts/notifier'
import { openInEditor } from './alerts/open-project'
import { createSpeaker } from './alerts/speaker'
import { createEventHandler } from './event-handler'
import { createHistoryWindow } from './history-window'
import { startEventServer, type EventServer } from './server/server'
import { openHistory } from './storage/history'
import { loadSettings } from './storage/settings'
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

  const settings = loadSettings()
  const speaker = await createSpeaker()
  const history = openHistory(join(app.getPath('userData'), 'history.jsonl'))
  const historyWindow = createHistoryWindow(history)
  app.on('second-instance', () => historyWindow.open())

  const handle = createEventHandler({
    speak: speaker.speak,
    notify: (title, body, projectDir) => notify(title, body, () => void openInEditor(projectDir)),
    readUsage: readClaudeUsage,
    addHistory: async (entry) => {
      await history.add(entry)
      historyWindow.added(entry)
    }
  })
  const onEvent = (event: AgentEvent): void => {
    console.log(`[event] ${event.agent} ${event.type}`)
    handle(event).catch((error: unknown) => console.error('[event] failed:', error))
  }

  let status: string
  try {
    server = await startEventServer({ ...settings, onEvent })
    status = `Listening on port ${server.port}`
  } catch (error) {
    const inUse = (error as NodeJS.ErrnoException).code === 'EADDRINUSE'
    status = inUse ? `Port ${settings.port} is already in use` : 'Could not start the local server'
    console.error('[server] failed to start:', error)
    notify('Assistant cannot receive alerts', status)
  }
  console.log(`[app] ${status}`)

  tray = createTray({
    status,
    onOpenHistory: historyWindow.open,
    onTestAlert: () => {
      speaker.speak('Boss, this is a test alert.')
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
