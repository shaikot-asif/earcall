import { app, type Tray } from 'electron'
import type { AgentEvent } from '../shared/events'
import { alertText } from './alerts/message'
import { notify } from './alerts/notifier'
import { openInEditor } from './alerts/open-project'
import { createSpeaker, type Speaker } from './alerts/speaker'
import { startEventServer, type EventServer } from './server/server'
import { loadSettings } from './storage/settings'
import { createTray } from './tray'

// Keeps the tray icon from being garbage collected.
let tray: Tray | undefined
let server: EventServer | undefined

function handleEvent(event: AgentEvent, speaker: Speaker): void {
  console.log(`[event] ${event.agent} ${event.type}`)
  const text = alertText(event)
  if (!text) return
  notify(text.title, text.body, () => void openInEditor(event.projectDir))
  speaker.speak(text.spoken)
}

async function main(): Promise<void> {
  await app.whenReady()
  app.dock?.hide()
  // Windows shows no notifications without an app ID. Unpackaged apps use the exe path.
  if (process.platform === 'win32') {
    app.setAppUserModelId(app.isPackaged ? 'com.shaikot-asif.assistant' : process.execPath)
  }

  const settings = loadSettings()
  const speaker = await createSpeaker()

  let status: string
  try {
    server = await startEventServer({
      ...settings,
      onEvent: (event) => handleEvent(event, speaker)
    })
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
    onTestAlert: () =>
      handleEvent(
        {
          agent: 'claude',
          type: 'done',
          sessionId: 'tray-test',
          projectDir: app.getAppPath(),
          time: Date.now()
        },
        speaker
      )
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
