import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { readClaudeUsage } from '../src/main/agents/claude/usage'
import { formatDuration, formatTokens, usageSummary } from '../src/shared/usage'

let dir: string
let transcriptPath: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'assistant-'))
  transcriptPath = join(dir, 'session.jsonl')
})
afterEach(() => rm(dir, { recursive: true }))

const START = '2026-12-28T09:00:00.000Z'
const user = (promptId: string, timestamp = START) => ({
  type: 'user',
  promptId,
  timestamp,
  message: { content: 'hi' }
})
const assistant = (id: string, output: number, text?: string, extra = {}) => ({
  type: 'assistant',
  message: {
    id,
    content: text ? [{ type: 'text', text }] : [{ type: 'tool_use' }],
    usage: {
      input_tokens: 1,
      output_tokens: output,
      cache_creation_input_tokens: 10,
      cache_read_input_tokens: 100,
      ...extra
    }
  }
})
const jsonl = (...entries: object[]) => entries.map((entry) => `${JSON.stringify(entry)}\n`).join('')

test('counts only the given prompt, and each message once', async () => {
  await writeFile(
    transcriptPath,
    jsonl(
      user('p1'),
      assistant('m1', 1000, 'earlier'),
      user('p2'),
      assistant('m2', 5),
      assistant('m2', 5),
      user('p2', '2026-12-28T09:05:00.000Z'), // A tool result.
      assistant('m3', 7, 'finished'),
      user('p3'),
      assistant('m4', 1000, 'later')
    )
  )
  expect(await readClaudeUsage({ transcriptPath, promptId: 'p2', message: 'finished' })).toEqual({
    usage: { input: 2, output: 12, cacheWrite: 20, cacheRead: 200 },
    startedAt: Date.parse(START)
  })
})

test('adds advisor calls and subagents', async () => {
  const iterations = [
    { type: 'message', output_tokens: 5 },
    { type: 'advisor_message', input_tokens: 50, output_tokens: 30 }
  ]
  await writeFile(transcriptPath, jsonl(user('p1'), assistant('m1', 5, 'ok', { iterations })))
  const subagents = join(dir, 'session', 'subagents')
  await mkdir(subagents, { recursive: true })
  await writeFile(join(subagents, 'agent-a.jsonl'), jsonl(user('p1'), assistant('s1', 40, 'sub')))
  await writeFile(join(subagents, 'agent-b.jsonl'), jsonl(user('p0'), assistant('s2', 999, 'old')))
  expect(await readClaudeUsage({ transcriptPath, promptId: 'p1', message: 'ok' })).toMatchObject({
    usage: { input: 52, output: 75, cacheWrite: 20, cacheRead: 200 }
  })
})

test('waits for a reply that is written late', async () => {
  await writeFile(transcriptPath, jsonl(user('p1'), assistant('m1', 5)))
  setTimeout(() => {
    void writeFile(transcriptPath, jsonl(user('p1'), assistant('m1', 5), assistant('m2', 6, 'ok')))
  }, 80)
  const { usage } = await readClaudeUsage({ transcriptPath, promptId: 'p1', message: 'ok' })
  expect(usage?.output).toBe(11)
})

test('reads further back when a prompt is larger than the first read', async () => {
  const filler = { type: 'other', text: 'x'.repeat(5 * 1024 * 1024) }
  await writeFile(
    transcriptPath,
    jsonl(user('p0'), user('p1'), assistant('m1', 5), filler, user('p1'), assistant('m2', 6, 'ok'))
  )
  const { usage } = await readClaudeUsage({ transcriptPath, promptId: 'p1', message: 'ok' })
  expect(usage?.output).toBe(11)
})

test.each([
  [950, '950'],
  [12_345, '12.3k'],
  [999_960, '1.0M'],
  [1_234_567, '1.2M']
])('formats %i tokens', (count, text) => expect(formatTokens(count)).toBe(text))

test.each([
  [8_400, '8s'],
  [125_000, '2m 5s'],
  [3_780_000, '1h 3m']
])('formats %i ms', (ms, text) => expect(formatDuration(ms)).toBe(text))

test('summarizes only what is known', () => {
  const usage = { input: 100, output: 400, cacheWrite: 500, cacheRead: 2000 }
  expect(usageSummary(usage, 8000)).toBe('3.0k tokens (2.0k from cache) · 8s')
  expect(usageSummary()).toBeUndefined()
})
