/** Last folder name, for Windows and macOS paths alike. */
export function projectName(dir: string): string {
  return dir.split(/[\\/]+/).filter(Boolean).at(-1) ?? dir
}

/** The same for every spelling of a folder. VS Code writes `f:\app`, and terminals `F:\app`. */
export function projectKey(dir: string): string {
  const trimmed = dir.replace(/(?<=[^\\/:])[\\/]+$/, '')
  return /^[a-z]:/i.test(trimmed) ? trimmed.replaceAll('/', '\\').toLowerCase() : trimmed
}
