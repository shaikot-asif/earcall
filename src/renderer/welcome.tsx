import { createRoot } from 'react-dom/client'
import { AgentConnection, api, StartupOption } from './setup-parts'

function App() {
  return (
    <main>
      <h1>Welcome to EarCall</h1>
      <p className="muted">
        Your AI agents call you when they're done, or when they need you. Connect the ones you use.
      </p>

      <AgentConnection agent="claude" name="1. Claude Code" />
      <AgentConnection agent="codex" name="2. Codex" />

      <section>
        <h2>3. Hear it</h2>
        <div className="row">
          <span>Make sure your sound is on.</span>
          <button className="button" onClick={() => void api.preview('done')}>
            Play a test
          </button>
        </div>
      </section>

      <section>
        <h2>4. Keep it running</h2>
        <StartupOption />
        <p>EarCall stays in the tray, near the clock. Alerts only work while it is running.</p>
        <a className="button primary" href="./history.html">
          Done
        </a>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
