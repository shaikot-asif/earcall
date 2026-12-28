import { join } from 'node:path'
import { app, Menu, nativeImage, Tray } from 'electron'

export interface TrayOptions {
  status: string
  onTestAlert: () => void
}

export function createTray({ status, onTestAlert }: TrayOptions): Tray {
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
      { label: 'Send test alert', click: onTestAlert },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
  return tray
}
