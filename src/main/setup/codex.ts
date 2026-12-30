import { readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Connection } from '../../shared/settings'
import { createHooksFile, type AgentSetup } from './hooks-file'

const SCRIPT = 'assistant-codex-hook'

/**
 * Codex hooks can only run a command, so a small script passes each message on with curl, which
 * Windows and macOS include. It must stay silent and succeed even when the app is closed, because
 * Codex acts on a hook's output and exit code.
 */
const WINDOWS_SCRIPT = `@"%SystemRoot%\\System32\\curl.exe" -q -K "%~dp0${SCRIPT}.conf" >nul 2>&1\r\n@exit /b 0\r\n`
const UNIX_SCRIPT = `/usr/bin/curl -q -K "$(dirname "$0")/${SCRIPT}.conf" >/dev/null 2>&1\nexit 0\n`

export interface CodexSetupOptions {
  port: number
  token: string
  /** Where to keep the script. */
  scriptDir: string
  /** Remembers whether Codex has used the hooks. It ignores them until the user approves them. */
  approved: { get(): boolean; set(value: boolean): void }
  path?: string
  platform?: NodeJS.Platform
}

export interface CodexSetup extends AgentSetup {
  /** Brings the script up to date with the current port and token, if Codex is connected. */
  refresh(): Promise<void>
}

export function codexHooksPath(): string {
  return join(process.env['CODEX_HOME'] || join(homedir(), '.codex'), 'hooks.json')
}

/**
 * Whether Codex's own settings list these hooks as trusted. Only used to tell the user which step is
 * next, so anything unexpected counts as no. This app never writes there: approving is up to the user.
 */
async function isTrusted(hooksPath: string, events: string[]): Promise<boolean> {
  try {
    const { hooks } = JSON.parse(await readFile(hooksPath, 'utf8')) as { hooks: Record<string, unknown[]> }
    const config = await readFile(join(dirname(hooksPath), 'config.toml'), 'utf8')
    const sections = config.replaceAll('\\\\', '\\').split(/^(?=\[)/m)
    return events.every((event) => {
      const index = hooks[event]!.findIndex((group) => JSON.stringify(group).includes(`${SCRIPT}.`))
      const name = event.replace(/(?<=[a-z])(?=[A-Z])/g, '_').toLowerCase()
      const key = `${hooksPath}:${name}:${index}:0`.toLowerCase()
      return sections.some(
        (section) =>
          section.startsWith('[hooks.state.') &&
          section.split('\n', 1)[0]!.toLowerCase().includes(key) &&
          /^trusted_hash\s*=/m.test(section)
      )
    })
  } catch {
    return false
  }
}

/** Codex may run this in PowerShell or cmd on Windows, so it has to work in both. */
function hookCommand(script: string, isWindows: boolean): string {
  if (!isWindows) return `/bin/sh '${script.replaceAll("'", `'\\''`)}'`
  // A full path, because cmd looks in the project folder first.
  const cmd = join(process.env['SystemRoot'] || 'C:\\Windows', 'System32', 'cmd.exe')
  return `${cmd} /d /c "${script}"`
}

export function createCodexSetup(options: CodexSetupOptions): CodexSetup {
  const { port, token, scriptDir, approved, path = codexHooksPath() } = options
  const isWindows = (options.platform ?? process.platform) === 'win32'
  const script = join(scriptDir, SCRIPT + (isWindows ? '.cmd' : '.sh'))

  const events = { UserPromptSubmit: undefined, Stop: undefined, PermissionRequest: undefined }
  const file = createHooksFile({
    path,
    // The command never holds the port or token: Codex asks for approval again when it changes.
    hook: { type: 'command', command: hookCommand(script, isWindows), timeout: 5 },
    events,
    isOurs: ({ type, command }) =>
      type === 'command' && typeof command === 'string' && command.includes(`${SCRIPT}.`)
  })

  async function writeScript(): Promise<void> {
    const config = [
      `url = "http://127.0.0.1:${port}/v1/events/codex"`,
      `header = "Authorization: Bearer ${token}"`,
      'header = "Content-Type: application/json"',
      // Sends large messages without waiting for permission first.
      'header = "Expect:"',
      'data-binary = "@-"',
      'noproxy = "*"',
      'connect-timeout = 0.5',
      'max-time = 3',
      ''
    ].join('\n')
    await writeFile(join(scriptDir, `${SCRIPT}.conf`), config, { mode: 0o600 })
    await writeFile(script, isWindows ? WINDOWS_SCRIPT : UNIX_SCRIPT)
  }

  async function withApproval(connection: Connection): Promise<Connection> {
    if (connection.state !== 'connected' || approved.get()) return connection
    const trusted = await isTrusted(path, Object.keys(events))
    return { ...connection, state: trusted ? 'approved' : 'unapproved' }
  }

  return {
    status: async () => withApproval(await file.status()),
    async disconnect() {
      const connection = await file.disconnect()
      if (connection.state === 'disconnected') approved.set(false)
      return connection
    },
    async connect() {
      try {
        await stat(dirname(path))
      } catch {
        const error = 'Codex was not found. Install it and open it once, then try again.'
        return { ...(await file.status()), error }
      }
      try {
        await writeScript()
      } catch (error) {
        return { ...(await file.status()), error: (error as Error).message }
      }
      // New or changed hooks need approval, even if earlier ones had it.
      if ((await file.status()).state !== 'connected') approved.set(false)
      return withApproval(await file.connect())
    },
    // Disconnecting leaves the script in place, because open Codex sessions may still call it.
    async refresh() {
      if ((await file.status()).state !== 'disconnected') await writeScript()
    }
  }
}
