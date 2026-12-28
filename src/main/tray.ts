import { join } from 'node:path'
import { app, Menu, nativeImage, Tray } from 'electron'

export interface TrayOptions {
  status: string
  onOpenHistory: () => void
  onOpenSettings: () => void
  onTestAlert: () => void
}

export function createTray(options: TrayOptions): Tray {
  const { status, onOpenHistory, onOpenSettings, onTestAlert } = options
  const isMac = process.platform === 'darwin'
  const file = isMac ? 'tray-mac.png' : 'tray.png'
  const icon = nativeImage.createFromPath(join(app.getAppPath(), 'resources', file))
  if (icon.isEmpty()) console.error('[tray] icon could not be loaded')
  icon.setTemplateImage(isMac)

  const tray = new Tray(icon)
  tray.setToolTip(`Assistant: ${status}`)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: status, enabled: false },
      { type: 'separator' },
      { label: 'Open history', click: onOpenHistory },
      { label: 'Settings', click: onOpenSettings },
      { label: 'Send test alert', click: onTestAlert },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
  // On macOS a click opens the menu instead.
  if (!isMac) tray.on('click', onOpenHistory)
  return tray
}
