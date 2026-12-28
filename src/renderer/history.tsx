import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { HistoryBridge, HistoryEntry } from '../shared/history'
import { projectName } from '../shared/project'
import { formatDuration, formatTokens, totalTokens } from '../shared/usage'

declare global {
  interface Window {
    assistantHistory: HistoryBridge
  }
}

const AGENT_NAMES = { claude: 'Claude', codex: 'Codex' }
const UNKNOWN = '–'

const isToday = (time: number): boolean =>
  new Date(time).toDateString() === new Date().toDateString()

const formatTime = (time: number): string =>
  new Date(time).toLocaleString(
    undefined,
    isToday(time) ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }
  )

function Today({ entries }: { entries: HistoryEntry[] }) {
  const today = entries.filter((entry) => isToday(entry.time))
  const tokens = today.reduce((sum, { usage }) => sum + (usage ? totalTokens(usage) : 0), 0)
  return (
    <span className="muted">
      Today: {today.length} {today.length === 1 ? 'response' : 'responses'}, {formatTokens(tokens)}{' '}
      tokens
    </span>
  )
}

function Row({ entry }: { entry: HistoryEntry }) {
  const { usage, durationMs } = entry
  const count = (value: number | undefined) => (value === undefined ? UNKNOWN : formatTokens(value))
  return (
    <tr>
      <td>{formatTime(entry.time)}</td>
      <td>{AGENT_NAMES[entry.agent]}</td>
      <td className="project" title={entry.projectDir}>
        {projectName(entry.projectDir)}
      </td>
      <td className={entry.type}>{entry.type === 'done' ? 'Done' : 'Failed'}</td>
      <td className="number">{durationMs === undefined ? UNKNOWN : formatDuration(durationMs)}</td>
      <td className="number">{count(usage && usage.input + usage.cacheWrite)}</td>
      <td className="number">{count(usage?.output)}</td>
      <td className="number">{count(usage?.cacheRead)}</td>
      <td className="number">{count(usage && totalTokens(usage))}</td>
    </tr>
  )
}

function App() {
  const [entries, setEntries] = useState<HistoryEntry[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const load = () => window.assistantHistory.list().then(setEntries, () => setFailed(true))
    window.assistantHistory.onAdded(() => void load())
    void load()
  }, [])

  if (failed) return <p className="empty error">The history file could not be read.</p>
  if (!entries) return null
  return (
    <>
      <header>
        <h1>History</h1>
        <Today entries={entries} />
      </header>
      {entries.length === 0 ? (
        <p className="empty muted">Nothing yet. Responses appear here when an agent finishes.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Agent</th>
              <th>Project</th>
              <th>Result</th>
              <th className="number">Duration</th>
              <th className="number">New input</th>
              <th className="number">Output</th>
              <th className="number">From cache</th>
              <th className="number">Total tokens</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry, index) => (
              <Row key={entries.length - index} entry={entry} />
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
