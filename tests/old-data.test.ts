import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { copyOldData } from '../src/main/storage/old-data'

test('copies old data once, and never over newer files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'earcall-'))
  const [from, to] = [join(dir, 'old'), join(dir, 'new')]
  await mkdir(to)
  await copyOldData(from, to)
  expect(await readdir(to)).toEqual([])

  await mkdir(from)
  await writeFile(join(from, 'config.json'), 'old')
  await writeFile(join(from, 'history.jsonl'), 'old')
  await copyOldData(from, to)
  await writeFile(join(to, 'config.json'), 'new')
  await copyOldData(from, to)
  expect(await readFile(join(to, 'config.json'), 'utf8')).toBe('new')
  expect(await readFile(join(to, 'history.jsonl'), 'utf8')).toBe('old')
  expect(await readdir(from)).toHaveLength(2)
  await rm(dir, { recursive: true })
})
