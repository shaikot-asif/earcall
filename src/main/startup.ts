import { app } from 'electron'
import type { Startup } from '../shared/settings'

/** Marks a start by the system on Windows, so the app can stay in the tray. */
const AT_LOGIN = '--at-login'

/** Only an installed app can start with the computer. */
export function getStartup(): Startup {
  const available = app.isPackaged
  return { available, enabled: available && app.getLoginItemSettings({ args: [AT_LOGIN] }).openAtLogin }
}

export function setStartup(enabled: boolean): void {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: enabled, args: [AT_LOGIN] })
}

export function startedAtLogin(): boolean {
  if (process.platform === 'darwin') return app.getLoginItemSettings().wasOpenedAtLogin
  return process.argv.includes(AT_LOGIN)
}
