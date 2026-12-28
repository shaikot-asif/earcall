import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { shell } from 'electron'
import { editorUrl } from './editor-url'

/** Opens a project folder in VS Code. */
export async function openInEditor(projectDir: string): Promise<void> {
  try {
    if (!isAbsolute(projectDir) || !(await stat(projectDir)).isDirectory()) {
      throw new Error('not a project folder')
    }
    await shell.openExternal(editorUrl(projectDir))
    console.log('[editor] opened the project')
  } catch (error) {
    console.error('[editor] could not open the project:', error)
  }
}
