import { randomBytes } from 'node:crypto'
import Store from 'electron-store'
import { cleanSettings, type Settings } from '../../shared/settings'

interface Stored {
  port: number
  token: string
  settings: Settings
}

export const DEFAULT_PORT = 7777

export interface SettingsStore {
  port: number
  token: string
  get(): Settings
  save(settings: unknown): void
}

/** Opens the settings file, creating the port and token on first run. */
export function openSettings(): SettingsStore {
  const store = new Store<Stored>({
    schema: {
      port: { type: 'integer', minimum: 1024, maximum: 65535 },
      token: { type: 'string', minLength: 32 },
      settings: { type: 'object' }
    }
  })
  if (!store.has('port')) store.set('port', DEFAULT_PORT)
  if (!store.has('token')) store.set('token', randomBytes(32).toString('hex'))
  return {
    port: store.get('port'),
    token: store.get('token'),
    get: () => cleanSettings(store.get('settings')),
    save: (settings) => store.set('settings', cleanSettings(settings))
  }
}
