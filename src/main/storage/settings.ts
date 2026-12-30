import { randomBytes } from 'node:crypto'
import Store from 'electron-store'
import { cleanSettings, type Settings } from '../../shared/settings'

interface Stored {
  port: number
  token: string
  settings: Settings
  codexApproved: boolean
  welcomeShown: boolean
  startupChosen: boolean
}

export const DEFAULT_PORT = 7777

export interface SettingsStore {
  port: number
  token: string
  get(): Settings
  save(settings: unknown): void
  savePort(port: number): void
  /** Returns true the first time only, for each name. */
  isFirst(name: 'welcomeShown' | 'startupChosen'): boolean
  /** Whether Codex has sent a message since it was connected, so its hooks must be approved. */
  codexApproved: { get(): boolean; set(value: boolean): void }
}

/** Opens the settings file, creating the port and token on first run. */
export function openSettings(): SettingsStore {
  const store = new Store<Stored>({
    schema: {
      port: { type: 'integer', minimum: 1024, maximum: 65535 },
      token: { type: 'string', minLength: 32 },
      settings: { type: 'object' },
      codexApproved: { type: 'boolean' },
      welcomeShown: { type: 'boolean' },
      startupChosen: { type: 'boolean' }
    }
  })
  if (!store.has('port')) store.set('port', DEFAULT_PORT)
  if (!store.has('token')) store.set('token', randomBytes(32).toString('hex'))
  return {
    port: store.get('port'),
    token: store.get('token'),
    get: () => cleanSettings(store.get('settings')),
    save: (settings) => store.set('settings', cleanSettings(settings)),
    savePort: (port) => store.set('port', port),
    isFirst(name) {
      if (store.get(name)) return false
      store.set(name, true)
      return true
    },
    codexApproved: {
      get: () => store.get('codexApproved') === true,
      set: (value) => store.set('codexApproved', value)
    }
  }
}
