import { join } from 'node:path'
import { BrowserWindow, ipcMain } from 'electron'
import { HISTORY_CHANNELS, type HistoryEntry } from '../shared/history'
import type { History } from './storage/history'
import { loadPage } from './load-page'

export interface HistoryWindow {
  open(): void
  added(entry: HistoryEntry): void
}

export function createHistoryWindow(history: History): HistoryWindow {
  let window: BrowserWindow | undefined
  ipcMain.handle(HISTORY_CHANNELS.list, () => history.list())

  return {
    open() {
      if (window) {
        if (window.isMinimized()) window.restore()
        window.show()
        window.focus()
        return
      }
      window = new BrowserWindow({
        width: 1000,
        height: 560,
        minWidth: 860,
        minHeight: 320,
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          preload: join(import.meta.dirname, '../preload/history.cjs'),
          sandbox: true,
          contextIsolation: true
        }
      })
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.once('ready-to-show', () => window?.show())
      window.on('closed', () => (window = undefined))
      loadPage(window, 'history.html').catch((error: unknown) =>
        console.error('[history] could not open the window:', error)
      )
    },
    added: (entry) => window?.webContents.send(HISTORY_CHANNELS.added, entry)
  }
}
