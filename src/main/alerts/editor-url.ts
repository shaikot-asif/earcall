/** VS Code link for a folder, from a Windows or macOS path. */
export function editorUrl(dir: string): string {
  const path = /^[a-z]:[\\/]/i.test(dir) ? `/${dir.replaceAll('\\', '/')}` : dir
  const encoded = path.split('/').map(encodeURIComponent).join('/').replace(/^\/([a-z])%3A/i, '/$1:')
  // The trailing slash tells VS Code this is a folder.
  return `vscode://file${encoded.replace(/\/*$/, '/')}`
}
