import type { Agent } from './events'

export const MESSAGE_KINDS = ['done', 'background', 'needsInput', 'failed'] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

/** `{agent}` and `{project}` are replaced when the message is spoken. */
export const DEFAULT_MESSAGES: Record<MessageKind, string> = {
  done: 'Boss, your {agent} response is ready in {project}.',
  background: 'Boss, {agent} replied in {project}, but background work is still running.',
  needsInput: 'Boss, {agent} needs your input in {project}.',
  failed: 'Boss, {agent} hit an error in {project}.'
}

export const MAX_MESSAGE_LENGTH = 300
export const VOICE_RATE = { min: 0.5, max: 2 } as const

export const THEMES = ['dark', 'light', 'system'] as const
export type Theme = (typeof THEMES)[number]

export interface Settings {
  theme: Theme
  agents: Record<Agent, boolean>
  voice: {
    enabled: boolean
    /** A system voice, or an empty string for the default one. */
    uri: string
    rate: number
    /** Pause music and videos while speaking. Only works on Windows. */
    pauseMedia: boolean
  }
  /** An empty message means the default. */
  messages: Record<MessageKind, string>
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  agents: { claude: true, codex: true },
  voice: { enabled: true, uri: '', rate: 1, pauseMedia: true },
  messages: { done: '', background: '', needsInput: '', failed: '' }
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/** Returns complete, valid settings from anything, using defaults where needed. */
export function cleanSettings(value: unknown): Settings {
  const { agents, voice, messages, theme } = record(value)
  const bool = (input: unknown, fallback: boolean) => (typeof input === 'boolean' ? input : fallback)
  const string = (input: unknown) => (typeof input === 'string' ? input : '')
  const message = (kind: MessageKind) => string(record(messages)[kind]).slice(0, MAX_MESSAGE_LENGTH)
  const rate = record(voice)['rate']
  return {
    theme: THEMES.find((option) => option === theme) ?? DEFAULT_SETTINGS.theme,
    agents: {
      claude: bool(record(agents)['claude'], true),
      codex: bool(record(agents)['codex'], true)
    },
    voice: {
      enabled: bool(record(voice)['enabled'], true),
      uri: string(record(voice)['uri']),
      rate:
        typeof rate === 'number' && Number.isFinite(rate)
          ? Math.min(VOICE_RATE.max, Math.max(VOICE_RATE.min, rate))
          : 1,
      pauseMedia: bool(record(voice)['pauseMedia'], true)
    },
    messages: {
      done: message('done'),
      background: message('background'),
      needsInput: message('needsInput'),
      failed: message('failed')
    }
  }
}

export function fillMessage(
  settings: Settings,
  kind: MessageKind,
  values: { agent: string; project: string }
): string {
  const template = settings.messages[kind].trim() || DEFAULT_MESSAGES[kind]
  return template.replace(/\{(agent|project)\}/g, (_match, key: 'agent' | 'project') => values[key])
}

/**
 * connected: the hooks point at this app. outdated: some are missing, or have an old port or token.
 * Codex also has unapproved: the user has not approved the hooks in Codex yet, and approved: they
 * have, but Codex has not sent a message yet.
 */
export type ConnectionState = 'connected' | 'outdated' | 'unapproved' | 'approved' | 'disconnected'

export interface Connection {
  state: ConnectionState
  /** The file the agent reads its hooks from. */
  path: string
  /** Claude Code is set to ignore all hooks. */
  hooksDisabled?: boolean
  error?: string
}

export const SETTINGS_CHANNELS = {
  get: 'settings:get',
  save: 'settings:save',
  preview: 'settings:preview',
  connection: 'settings:connection',
  connect: 'settings:connect',
  disconnect: 'settings:disconnect',
  approveCodex: 'settings:approve-codex',
  connectionChanged: 'settings:connection-changed',
  startup: 'settings:startup',
  setStartup: 'settings:set-startup'
} as const

/** Whether the app starts with the computer. The system keeps this, not the settings file. */
export interface Startup {
  enabled: boolean
  /** False when running from source, because there is no installed app to start. */
  available: boolean
}

export interface SettingsBridge {
  /** Whether this system lets the app pause music and videos. */
  canPauseMedia: boolean
  get(): Promise<Settings>
  save(settings: Settings): Promise<void>
  preview(kind: MessageKind): Promise<void>
  connection(agent: Agent): Promise<Connection>
  connect(agent: Agent): Promise<Connection>
  disconnect(agent: Agent): Promise<Connection>
  /** Opens the page in VS Code where Codex hooks are approved. Returns false if that failed. */
  approveCodex(): Promise<boolean>
  startup(): Promise<Startup>
  setStartup(enabled: boolean): Promise<Startup>
  /** Returns a function that stops listening. */
  onConnectionChanged(handler: () => void): () => void
}
