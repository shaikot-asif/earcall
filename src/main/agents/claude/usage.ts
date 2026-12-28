import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { TokenUsage } from '../../../shared/usage'

const FIRST_READ_BYTES = 4 * 1024 * 1024
/** The transcript is written just after the hook fires, usually within 20 ms. */
const RETRY_DELAYS_MS = [50, 150, 300, 500, 1000]

interface RawUsage {
  input_tokens?: number
  output_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
  iterations?: (RawUsage & { type?: string })[]
}

interface Entry {
  type?: string
  promptId?: string
  timestamp?: string
  message?: { id?: string; usage?: RawUsage; content?: unknown }
}

interface PromptRecord {
  /** Usage by message ID. A message spans several lines that repeat the same usage. */
  usage: Map<string, RawUsage>
  lastText?: string
  startedAt?: number
  /** False if the prompt might have begun before the part that was read. */
  sawStart: boolean
}

function lastText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined
  const block = content.findLast((item: { type?: string } | null) => item?.type === 'text')
  return typeof block?.text === 'string' ? block.text.trim() : undefined
}

function collect(text: string, promptId: string, fromStart: boolean): PromptRecord {
  const record: PromptRecord = { usage: new Map(), sawStart: fromStart }
  let current: string | undefined
  for (const line of text.split('\n')) {
    // Skips the many large lines of other kinds without parsing them.
    if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) continue
    let entry: Entry
    try {
      entry = JSON.parse(line) as Entry
    } catch {
      continue // The last line may still be being written.
    }
    if (entry.type === 'user' && entry.promptId) {
      current = entry.promptId
      if (current !== promptId) record.sawStart = true
      else if (record.startedAt === undefined && entry.timestamp) {
        record.startedAt = Date.parse(entry.timestamp) || undefined
      }
    } else if (entry.type === 'assistant' && current === promptId && entry.message) {
      const { id, usage, content } = entry.message
      if (id && usage) record.usage.set(id, usage)
      record.lastText = lastText(content) ?? record.lastText
    }
  }
  return record
}

/** Reads back from the end, because transcripts can be tens of megabytes. */
async function readPrompt(path: string, promptId: string): Promise<PromptRecord> {
  const file = await open(path)
  try {
    const { size } = await file.stat()
    for (let length = FIRST_READ_BYTES; ; length *= 4) {
      const start = Math.max(0, size - length)
      const { buffer, bytesRead } = await file.read(Buffer.alloc(size - start), 0, size - start, start)
      const record = collect(buffer.toString('utf8', 0, bytesRead), promptId, start === 0)
      if (record.sawStart) return record
    }
  } finally {
    await file.close()
  }
}

/** Subagents write their own files, tagged with the prompt that started them. */
async function readSubagents(transcriptPath: string, promptId: string, since: number): Promise<PromptRecord[]> {
  const dir = join(transcriptPath.replace(/\.jsonl$/, ''), 'subagents')
  const names = await readdir(dir, { recursive: true }).catch(() => [])
  const records = names
    .filter((name) => name.endsWith('.jsonl'))
    .map(async (name) => {
      const path = join(dir, name)
      if ((await stat(path)).mtimeMs < since) return null
      return readPrompt(path, promptId)
    })
  return (await Promise.all(records)).filter((record) => record !== null)
}

function add(total: TokenUsage, raw: RawUsage): void {
  total.input += raw.input_tokens ?? 0
  total.output += raw.output_tokens ?? 0
  total.cacheWrite += raw.cache_creation_input_tokens ?? 0
  total.cacheRead += raw.cache_read_input_tokens ?? 0
}

export interface UsageQuery {
  transcriptPath: string
  promptId: string
  /** The final reply, which shows whether the transcript is up to date. */
  message?: string
}

export interface PromptUsage {
  usage?: TokenUsage
  /** When the prompt was sent, in milliseconds since the epoch. */
  startedAt?: number
}

/** Adds up every token one prompt used, including subagents and advisor calls. */
export async function readClaudeUsage(query: UsageQuery): Promise<PromptUsage> {
  const { transcriptPath, promptId, message } = query
  let main = await readPrompt(transcriptPath, promptId)
  for (const delay of RETRY_DELAYS_MS) {
    if (message === undefined ? main.usage.size > 0 : main.lastText === message.trim()) break
    await sleep(delay)
    main = await readPrompt(transcriptPath, promptId)
  }

  const { startedAt } = main
  const messages = new Map(main.usage)
  for (const record of await readSubagents(transcriptPath, promptId, startedAt ?? 0)) {
    for (const [id, usage] of record.usage) messages.set(id, usage)
  }
  if (messages.size === 0) return { startedAt }

  const total: TokenUsage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 }
  for (const usage of messages.values()) {
    add(total, usage)
    // The main numbers leave advisor calls out.
    for (const step of usage.iterations ?? []) if (step.type === 'advisor_message') add(total, step)
  }
  return { usage: total, startedAt }
}
