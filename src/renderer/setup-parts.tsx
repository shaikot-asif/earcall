import { useEffect, useState } from 'react'
import type { Agent } from '../shared/events'
import type { Connection, SettingsBridge, Startup } from '../shared/settings'

declare global {
  interface Window {
    earcallSettings: SettingsBridge
  }
}

export const api = window.earcallSettings

const CONNECTION_LABELS = {
  connected: 'Connected',
  outdated: 'Needs an update',
  unapproved: 'Waiting for your approval in Codex',
  approved: 'Almost done: send Codex a message',
  disconnected: 'Not connected'
}

export function AgentConnection({ agent, name }: { agent: Agent; name: string }) {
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

export function StartupOption() {
  const [startup, setStartup] = useState<Startup>()
  useEffect(() => void api.startup().then(setStartup), [])
  if (!startup) return null
  return (
    <>
      <label className="check">
        <input
          type="checkbox"
          checked={startup.enabled}
          disabled={!startup.available}
          onChange={(event) => void api.setStartup(event.target.checked).then(setStartup)}
        />
        Start EarCall with the computer
      </label>
      {!startup.available && <p className="muted">Available once EarCall is installed.</p>}
    </>
  )
}
