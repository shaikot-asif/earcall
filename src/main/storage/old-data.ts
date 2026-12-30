import { constants, copyFile } from 'node:fs/promises'
import { join } from 'node:path'

/** config.json comes last: once it exists, the copy is complete and never runs again. */
const FILES = ['history.jsonl', 'seen.json', 'config.json']

/** Brings settings and history over from before the app was renamed. The old files are kept. */
export async function copyOldData(from: string, to: string): Promise<void> {
  for (const name of FILES) {
    try {
      await copyFile(join(from, name), join(to, name), constants.COPYFILE_EXCL)
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      if (code !== 'ENOENT' && code !== 'EEXIST') console.error(`[data] could not copy ${name}:`, error)
    }
  }
}
