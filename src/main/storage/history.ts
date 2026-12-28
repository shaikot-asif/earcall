import { appendFile, readFile } from 'node:fs/promises'
import type { HistoryEntry } from '../../shared/history'

const MAX_LISTED = 500

export interface History {
  add(entry: HistoryEntry): Promise<void>
  /** The most recent entries, newest first. */
  list(): Promise<HistoryEntry[]>
}

export function openHistory(path: string): History {
  return {
    add: (entry) => appendFile(path, `${JSON.stringify(entry)}\n`),
    async list() {
      const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return ''
        throw error
      })
      const entries: HistoryEntry[] = []
      for (const line of text.split('\n').filter(Boolean).slice(-MAX_LISTED)) {
        try {
          entries.push(JSON.parse(line) as HistoryEntry)
        } catch {
          console.warn('[history] skipped a damaged line')
        }
      }
      return entries.reverse()
    }
  }
}
