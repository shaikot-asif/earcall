import { appendFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { openHistory } from '../src/main/storage/history'
import type { HistoryEntry } from '../src/shared/history'

test('lists entries newest first and survives a damaged line', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const dir = await mkdtemp(join(tmpdir(), 'assistant-'))
  const path = join(dir, 'history.jsonl')
  const history = openHistory(path)
  const entry: HistoryEntry = { time: 1, agent: 'claude', type: 'done', projectDir: '/a' }
  expect(await history.list()).toEqual([])
  await history.add(entry)
  await appendFile(path, '{"time":\n')
  await history.add({ ...entry, time: 2 })
  expect((await history.list()).map(({ time }) => time)).toEqual([2, 1])
  await rm(dir, { recursive: true })
  warn.mockRestore()
})
