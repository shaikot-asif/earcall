import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AGENT_NAMES } from '../shared/agents'
import { AGENTS, type Agent } from '../shared/events'
import {
  DEFAULT_MESSAGES,
  MAX_MESSAGE_LENGTH,
  MESSAGE_KINDS,
  THEMES,
  VOICE_RATE,
  type Connection,
  type MessageKind,
  type Settings,
  type SettingsBridge,
  type Theme
} from '../shared/settings'

declare global {
  interface Window {
    assistantSettings: SettingsBridge
  }
}

const api = window.assistantSettings

const MESSAGE_LABELS: Record<MessageKind, string> = {
  done: 'Finished',
  background: 'Finished, with background work still running',
  needsInput: 'Needs your input',
  failed: 'Stopped with an error'
}

const THEME_LABELS: Record<Theme, string> = {
  dark: 'Midnight',
  light: 'Light',
  system: 'Same as system'
}

const CONNECTION_LABELS = {
  connected: 'Connected',
  outdated: 'Needs an update',
  unapproved: 'Waiting for your approval in Codex',
  approved: 'Almost done: send Codex a message',
  disconnected: 'Not connected'
}

function AgentConnection({ agent, name }: { agent: Agent; name: string }) {
  const [connection, setConnection] = useState<Connection>()
  const [busy, setBusy] = useState(false)
  const [openFailed, setOpenFailed] = useState(false)

  const run = async (action: () => Promise<Connection>) => {
    setBusy(true)
    try {
      setConnection(await action())
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const refresh = () => void run(() => api.connection(agent))
    refresh()
    // The file may have been edited while this window was in the background.
    window.addEventListener('focus', refresh)
    const stopListening = api.onConnectionChanged(refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      stopListening()
    }
  }, [agent])

  if (!connection) return null
  const { state, path, error, hooksDisabled } = connection
  return (
    <section>
      <h2>{name}</h2>
      <div className="row">
        <span className={state} role="status">
          {CONNECTION_LABELS[state]}
        </span>
        {(state === 'outdated' || state === 'disconnected') && (
          <button className="button" disabled={busy} onClick={() => void run(() => api.connect(agent))}>
            {state === 'outdated' ? 'Update' : 'Connect'}
          </button>
        )}
        {state === 'unapproved' && (
          <button
            className="button primary"
            onClick={() => void api.approveCodex().then((opened) => setOpenFailed(!opened))}
          >
            Approve in Codex
          </button>
        )}
        {state !== 'disconnected' && (
          <button className="button" disabled={busy} onClick={() => void run(() => api.disconnect(agent))}>
            Disconnect
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {hooksDisabled && (
        <p className="error">Claude Code is set to ignore all hooks (disableAllHooks).</p>
      )}
      {state === 'unapproved' && (
        <>
          {openFailed && <p className="error">VS Code could not be opened. Open it yourself, then go to the Codex settings and choose Hooks.</p>}
          <p>Codex asks you to approve new hooks once, before it will send alerts.</p>
          <ol>
            <li>
              Click <b>Approve in Codex</b>. VS Code opens.
            </li>
            <li>
              If VS Code asks whether to allow the Codex extension to open a link, choose <b>Open</b>.
            </li>
            <li>
              Trust the three hooks: <b>UserPromptSubmit</b>, <b>Stop</b> and <b>PermissionRequest</b>.
            </li>
            <li>Start a new Codex chat and send any message. This page then changes to Connected.</li>
          </ol>
          <p className="muted">
            Using Codex in a terminal? Type <code>/hooks</code> there instead.
          </p>
        </>
      )}
      {state === 'approved' && (
        <p>
          The hooks are approved. Start a new Codex chat and send any message, and this page changes
          to Connected. To leave the Codex settings in VS Code, press <kbd>Ctrl/Cmd+Shift+P</kbd> and
          choose <b>New Chat in ChatGPT Sidebar</b>.
        </p>
      )}
      <p className="muted">
        Connecting adds hooks to <code>{path}</code>. Your other settings and hooks are kept, and
        Disconnect removes only what was added.
      </p>
    </section>
  )
}

function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(() => speechSynthesis.getVoices())
  useEffect(() => {
    const update = () => setVoices(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', update)
    update()
    return () => speechSynthesis.removeEventListener('voiceschanged', update)
  }, [])
  return voices
}

function App() {
  const [settings, setSettings] = useState<Settings>()
  const [saveFailed, setSaveFailed] = useState(false)
  const voices = useVoices()

  useEffect(() => void api.get().then(setSettings), [])
  if (!settings) return null

  const save = (changes: Partial<Settings>) => {
    const next = { ...settings, ...changes }
    setSettings(next)
    api.save(next).then(
      () => setSaveFailed(false),
      () => setSaveFailed(true)
    )
  }
  const { agents, voice, messages, theme } = settings

  return (
    <main>
      <h1>Settings</h1>
      <p className={saveFailed ? 'error' : 'muted'} role="status">
        {saveFailed ? 'Your last change could not be saved.' : 'Changes are saved as you make them.'}
      </p>

      <AgentConnection agent="claude" name="Claude Code" />
      <AgentConnection agent="codex" name="Codex" />

      <section>
        <h2>Alerts</h2>
        {AGENTS.map((agent) => (
          <label className="check" key={agent}>
            <input
              type="checkbox"
              checked={agents[agent]}
              onChange={(event) => save({ agents: { ...agents, [agent]: event.target.checked } })}
            />
            Alert me about {AGENT_NAMES[agent]}
          </label>
        ))}
        <p className="muted">History is recorded even when alerts are off.</p>
      </section>

      <section>
        <h2>Voice</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={voice.enabled}
            onChange={(event) => save({ voice: { ...voice, enabled: event.target.checked } })}
          />
          Speak alerts
        </label>
        <label className="field">
          <span>Voice</span>
          <select
            value={voices.some(({ voiceURI }) => voiceURI === voice.uri) ? voice.uri : ''}
            onChange={(event) => save({ voice: { ...voice, uri: event.target.value } })}
          >
            <option value="">System default</option>
            {voices.map(({ voiceURI, name, lang }) => (
              <option key={voiceURI} value={voiceURI}>
                {name} ({lang})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Speed: {voice.rate.toFixed(1)}×</span>
          <input
            type="range"
            min={VOICE_RATE.min}
            max={VOICE_RATE.max}
            step={0.1}
            value={voice.rate}
            onChange={(event) => save({ voice: { ...voice, rate: event.target.valueAsNumber } })}
          />
        </label>
      </section>

      <section>
        <h2>Messages</h2>
        <p className="muted">
          Use {'{project}'} and {'{agent}'} for the names. Leave a message empty for the default.
        </p>
        {MESSAGE_KINDS.map((kind) => (
          <label className="field" key={kind}>
            <span>{MESSAGE_LABELS[kind]}</span>
            <span className="row">
              <input
                type="text"
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder={DEFAULT_MESSAGES[kind]}
                value={messages[kind]}
                onChange={(event) => save({ messages: { ...messages, [kind]: event.target.value } })}
              />
              <button
                className="button"
                aria-label={`Play: ${MESSAGE_LABELS[kind]}`}
                onClick={() => void api.preview(kind)}
              >
                Play
              </button>
            </span>
          </label>
        ))}
      </section>

      <section>
        <h2>Appearance</h2>
        <label className="field">
          <span>Theme</span>
          <select
            value={theme}
            onChange={(event) => save({ theme: event.target.value as Theme })}
          >
            {THEMES.map((option) => (
              <option key={option} value={option}>
                {THEME_LABELS[option]}
              </option>
            ))}
          </select>
        </label>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
