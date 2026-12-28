import { randomBytes } from 'node:crypto'
import Store from 'electron-store'

interface Settings {
  port: number
  token: string
}

export const DEFAULT_PORT = 7777

/** Reads the port and token, creating the token on first run. */
export function loadSettings(): Settings {
  const store = new Store<Settings>({
    schema: {
      port: { type: 'integer', minimum: 1024, maximum: 65535 },
      token: { type: 'string', minLength: 32 }
    }
  })
  if (!store.has('port')) store.set('port', DEFAULT_PORT)
  if (!store.has('token')) store.set('token', randomBytes(32).toString('hex'))
  return { port: store.get('port'), token: store.get('token') }
}
