import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AGENT_NAMES } from '../shared/agents'
import {
  groupByProject,
  type HistoryBridge,
  type HistoryData,
  type HistoryEntry,
  type ProjectGroup
} from '../shared/history'
import { projectName } from '../shared/project'
import { formatDuration, formatTokens, totalTokens } from '../shared/usage'

declare global {
  interface Window {
    assistantHistory: HistoryBridge
  }
}

const api = window.assistantHistory
const UNKNOWN = '–'
/** How long a viewed row keeps its dot, to show which ones were new. */
const VIEWED_DOT_MS = 2500

const isToday = (time: number): boolean =>
  new Date(time).toDateString() === new Date().toDateString()

const formatTime = (time: number): string =>
  new Date(time).toLocaleString(
    undefined,
    isToday(time) ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }
  )

const responses = (count: number): string => `${count} ${count === 1 ? 'response' : 'responses'}`

function todaySummary(entries: HistoryEntry[]): string {
  const today = entries.filter((entry) => isToday(entry.time))
  const tokens = today.reduce((sum, { usage }) => sum + (usage ? totalTokens(usage) : 0), 0)
  return `Today: ${responses(today.length)}, ${formatTokens(tokens)} tokens`
}

function Row({ entry, isNew }: { entry: HistoryEntry; isNew: boolean }) {
  const { usage, durationMs } = entry
  const count = (value: number | undefined) => (value === undefined ? UNKNOWN : formatTokens(value))
  return (
    <tr>
      <td className="time">
        {isNew && <span className="dot" role="img" aria-label="New" />}
        {formatTime(entry.time)}
      </td>
      <td>{AGENT_NAMES[entry.agent]}</td>
      <td className={entry.type}>{entry.type === 'done' ? 'Done' : 'Failed'}</td>
      <td className="number">{durationMs === undefined ? UNKNOWN : formatDuration(durationMs)}</td>
      <td className="number">{count(usage && usage.input + usage.cacheWrite)}</td>
      <td className="number">{count(usage?.output)}</td>
      <td className="number">{count(usage?.cacheRead)}</td>
      <td className="number">{count(usage && totalTokens(usage))}</td>
    </tr>
  )
}

interface ProjectProps {
  group: ProjectGroup
  /** While expanded, entries after this time show a dot. Undefined when collapsed. */
  newSince: number | undefined
  onToggle: () => void
}

function Project({ group, newSince, onToggle }: ProjectProps) {
  const expanded = newSince !== undefined
  const { entries, newCount, projectDir, tokens } = group
  return (
    <section>
      <h2>
        <button className="project" aria-expanded={expanded} onClick={onToggle}>
          <span className="chevron" aria-hidden="true" />
          <span className="name">{projectName(projectDir)}</span>
          {newCount > 0 && (
            <span className="new">
              <span className="dot" />
              {newCount} new
            </span>
          )}
          <span className="path muted" title={projectDir}>
            {projectDir}
          </span>
          <span className="muted">
            {responses(entries.length)} · {formatTokens(tokens)} tokens
          </span>
          <span className="last">{formatTime(entries[0]!.time)}</span>
        </button>
      </h2>
      {expanded && (
        <table>
          <thead>
            <tr>
              <th className="time">Time</th>
              <th>Agent</th>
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
              <Row
                key={entries.length - index}
                entry={entry}
                isNew={entry.time > newSince}
              />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function useFocused(): boolean {
  const [focused, setFocused] = useState(() => document.hasFocus())
  useEffect(() => {
    const update = () => setFocused(document.hasFocus())
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
    }
  }, [])
  return focused
}

function App() {
  const [data, setData] = useState<HistoryData>()
  const [failed, setFailed] = useState(false)
  /** Expanded projects, with the time after which their entries were new. */
  const [expanded, setExpanded] = useState<ReadonlyMap<string, number>>(new Map())
  const focused = useFocused()
  const groups = useMemo(() => (data ? groupByProject(data) : []), [data])

  useEffect(() => {
    const load = () => void api.load().then(setData, () => setFailed(true))
    api.onChanged(load)
    load()
  }, [])

  // Responses that arrive in an expanded project count as seen once the user looks at the window.
  useEffect(() => {
    if (!focused) return
    for (const { key, newCount } of groups) {
      if (newCount > 0 && expanded.has(key)) void api.markSeen(key)
    }
  }, [groups, expanded, focused])

  useEffect(() => {
    const viewed = groups.filter(({ key, seenUntil }) => seenUntil > (expanded.get(key) ?? Infinity))
    if (viewed.length === 0) return
    const timer = setTimeout(() => {
      setExpanded(new Map([...expanded, ...viewed.map((group) => [group.key, group.seenUntil] as const)]))
    }, VIEWED_DOT_MS)
    return () => clearTimeout(timer)
  }, [groups, expanded])

  if (failed) return <p className="empty error">The history file could not be read.</p>
  if (!data) return null

  const toggle = ({ key, newCount, seenUntil }: ProjectGroup) => {
    const next = new Map(expanded)
    if (!next.delete(key)) {
      next.set(key, seenUntil)
      // Expanding a project is viewing it.
      if (newCount > 0) void api.markSeen(key)
    }
    setExpanded(next)
  }

  return (
    <>
      <header>
        <h1>History</h1>
        <span className="muted">{todaySummary(data.entries)}</span>
        {groups.some(({ newCount }) => newCount > 0) && (
          <button className="button" onClick={() => void api.markSeen()}>Mark all as seen</button>
        )}
      </header>
      {groups.length === 0 && (
        <p className="empty muted">Nothing yet. Responses appear here when an agent finishes.</p>
      )}
      {groups.map((group) => (
        <Project
          key={group.key}
          group={group}
          newSince={expanded.get(group.key)}
          onToggle={() => toggle(group)}
        />
      ))}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
