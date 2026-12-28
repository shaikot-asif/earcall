import type { Agent } from './events'
import type { TokenUsage } from './usage'

/** One finished response. Prompts and replies are never stored. */
export interface HistoryEntry {
  time: number
  agent: Agent
  type: 'done' | 'failed'
  projectDir: string
  usage?: TokenUsage
  durationMs?: number
}

export const HISTORY_CHANNELS = { list: 'history:list', added: 'history:added' } as const

export interface HistoryBridge {
  list(): Promise<HistoryEntry[]>
  onAdded(handler: (entry: HistoryEntry) => void): void
}
