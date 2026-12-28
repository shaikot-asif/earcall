/** Last folder name, for Windows and macOS paths alike. */
export function projectName(dir: string): string {
  return dir.split(/[\\/]+/).filter(Boolean).at(-1) ?? dir
}
