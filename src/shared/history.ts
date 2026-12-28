import type { Agent } from './events'
import { projectKey } from './project'
import { totalTokens, type TokenUsage } from './usage'

/** One finished response. Prompts and replies are never stored. */
export interface HistoryEntry {
  time: number
  agent: Agent
  type: 'done' | 'failed'
  projectDir: string
  usage?: TokenUsage
  durationMs?: number
}

/** What the user has already looked at. */
export interface Seen {
  /** Everything up to this time counts as seen, in every project. */
  all: number
  /** The latest time seen in each project, by project key. */
  projects: Record<string, number>
}

export interface HistoryData {
  /** Newest first. */
  entries: HistoryEntry[]
  seen: Seen
}

export interface ProjectGroup {
  key: string
  projectDir: string
  entries: HistoryEntry[]
  /** Entries after this time are new. */
  seenUntil: number
  newCount: number
  tokens: number
}

/** Groups entries by project, with the most recently active project first. */
export function groupByProject({ entries, seen }: HistoryData): ProjectGroup[] {
  const groups = new Map<string, ProjectGroup>()
  for (const entry of entries) {
    const key = projectKey(entry.projectDir)
    let group = groups.get(key)
    if (!group) {
      const seenUntil = Math.max(seen.all, seen.projects[key] ?? 0)
      group = { key, projectDir: entry.projectDir, entries: [], seenUntil, newCount: 0, tokens: 0 }
      groups.set(key, group)
    }
    group.entries.push(entry)
    if (entry.time > group.seenUntil) group.newCount++
    if (entry.usage) group.tokens += totalTokens(entry.usage)
  }
  return [...groups.values()]
}

export const HISTORY_CHANNELS = {
  load: 'history:load',
  markSeen: 'history:mark-seen',
  changed: 'history:changed'
} as const

export interface HistoryBridge {
  load(): Promise<HistoryData>
  /** Marks one project as seen, or every project if no key is given. */
  markSeen(key?: string): Promise<void>
  onChanged(handler: () => void): void
}
