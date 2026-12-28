import { join } from 'node:path'
import type { BrowserWindow } from 'electron'

/** Loads a page from the dev server in development, or from the built files. */
export function loadPage(window: BrowserWindow, page: string): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  return devUrl
    ? window.loadURL(`${devUrl}/${page}`)
    : window.loadFile(join(import.meta.dirname, '../renderer', page))
}
