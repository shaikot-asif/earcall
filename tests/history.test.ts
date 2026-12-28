import { appendFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { openHistory } from '../src/main/storage/history'
import { groupByProject, type HistoryEntry } from '../src/shared/history'
import { projectKey } from '../src/shared/project'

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

const at = (time: number, projectDir: string, output?: number): HistoryEntry => ({
  time,
  agent: 'claude',
  type: 'done',
  projectDir,
  usage: output === undefined ? undefined : { input: 0, output, cacheWrite: 0, cacheRead: 0 }
})

test('groups by project, most recent first, and counts what is new', () => {
  const entries = [at(9, 'f:\\api', 5), at(8, '/web'), at(7, 'F:\\api', 6), at(3, '/old')]
  const groups = groupByProject({ entries, seen: { all: 4, projects: { [projectKey('F:\\api')]: 7 } } })
  expect(
    groups.map(({ projectDir, entries, newCount, tokens }) => [projectDir, entries.length, newCount, tokens])
  ).toEqual([
    ['f:\\api', 2, 1, 11],
    ['/web', 1, 1, 0],
    ['/old', 1, 0, 0]
  ])
})

test('keeps macOS folders that differ apart', () => {
  expect(projectKey('/Users/me/app/')).toBe('/Users/me/app')
  expect(projectKey('/Users/me/App')).not.toBe(projectKey('/Users/me/app'))
  expect(projectKey('/')).toBe('/')
  expect(projectKey('F:\\')).toBe('f:\\')
})
