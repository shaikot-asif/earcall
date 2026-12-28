import { join } from 'node:path'
import { BrowserWindow, nativeTheme, type BrowserWindowConstructorOptions } from 'electron'
import { loadPage } from './load-page'

export interface PageWindow {
  open(): void
  send(channel: string): void
}

/** A window for one page, opened at most once. `name` is the page and its preload script. */
export function createPageWindow(
  name: string,
  options: BrowserWindowConstructorOptions
): PageWindow {
  let window: BrowserWindow | undefined
  return {
    open() {
      if (window) {
        if (window.isMinimized()) window.restore()
        window.show()
        window.focus()
        return
      }
      window = new BrowserWindow({
        ...options,
        // Matches --bg in base.css, so the window doesn't flash while loading.
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#07080b' : '#ffffff',
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          preload: join(import.meta.dirname, `../preload/${name}.cjs`),
          sandbox: true,
          contextIsolation: true
        }
      })
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.once('ready-to-show', () => window?.show())
      window.on('closed', () => (window = undefined))
      loadPage(window, `${name}.html`).catch((error: unknown) =>
        console.error(`[${name}] could not open the window:`, error)
      )
    },
    send: (channel) => window?.webContents.send(channel)
  }
}
