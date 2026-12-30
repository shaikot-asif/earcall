import { join } from 'node:path'
import { BrowserWindow, nativeTheme } from 'electron'
import { loadPage } from './load-page'

export type Page = 'history' | 'settings' | 'welcome'

export interface AppWindow {
  /** Shows a page, opening the window if needed. */
  open(page: Page): void
  send(channel: string): void
}

/** The one window for every page. The menu in History and Settings links them together. */
export function createAppWindow(): AppWindow {
  let window: BrowserWindow | undefined

  function create(): BrowserWindow {
    const created = new BrowserWindow({
      width: 1000,
      height: 680,
      minWidth: 860,
      minHeight: 320,
      // Matches --bg in base.css, so the window doesn't flash while loading.
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#07080b' : '#ffffff',
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/app.cjs'),
        sandbox: true,
        contextIsolation: true
      }
    })
    created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    created.once('ready-to-show', () => created.show())
    created.on('closed', () => (window = undefined))
    return created
  }

  return {
    open(page) {
      const isOpen = window !== undefined
      window ??= create()
      if (!window.webContents.getURL().endsWith(`/${page}.html`)) {
        loadPage(window, `${page}.html`).catch((error: unknown) =>
          console.error(`[window] could not open ${page}:`, error)
        )
      }
      if (!isOpen) return
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
    },
    send: (channel) => window?.webContents.send(channel)
  }
}
