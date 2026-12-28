// Sends a fake agent event to the running app.
// Usage: npm run fake-event -- [done|needs-input|failed|started] [claude|codex] [project folder]
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const [type = 'done', agent = 'claude', projectDir = process.cwd()] = process.argv.slice(2)

const appData = {
  win32: process.env.APPDATA,
  darwin: join(homedir(), 'Library', 'Application Support')
}[process.platform] ?? process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config')

try {
  const { port, token } = JSON.parse(readFileSync(join(appData, 'assistant', 'config.json'), 'utf8'))
  const response = await fetch(`http://127.0.0.1:${port}/v1/events/test`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ agent, type, sessionId: 'fake-session', projectDir })
  })
  console.log(response.status, await response.text())
  if (!response.ok) process.exitCode = 1
} catch (error) {
  console.error(`Could not reach the app. Is it running? (${error.cause?.code ?? error.message})`)
  process.exitCode = 1
}
