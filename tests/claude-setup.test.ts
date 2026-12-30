import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createClaudeSetup } from '../src/main/setup/claude'
import type { AgentSetup } from '../src/main/setup/hooks-file'

const token = 'a'.repeat(64)
let dir: string
let path: string
let setup: AgentSetup

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'assistant-'))
  path = join(dir, 'settings.json')
  setup = createClaudeSetup({ port: 7777, token, path })
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true })
})

const read = async () => JSON.parse(await readFile(path, 'utf8'))
const userHook = { type: 'command', command: 'echo hi' }

// Odd formatting on purpose: undo must bring back every byte.
const ORIGINAL =
  '{\r\n    "theme": "dark",  "list": [1,2],\r\n    "hooks": { "Stop": [ { "hooks": [ {"type":"command","command":"echo hi"} ] } ], "PreToolUse": [] }\r\n}'

test('connects next to existing hooks, and undo restores the file exactly', async () => {
  await writeFile(path, ORIGINAL)
  expect((await setup.status()).state).toBe('disconnected')
  expect((await setup.connect()).state).toBe('connected')

  const { theme, list, hooks } = await read()
  expect({ theme, list }).toEqual({ theme: 'dark', list: [1, 2] })
  expect(hooks.Stop).toHaveLength(2)
  expect(hooks.Stop[0].hooks).toEqual([userHook])
  expect(Object.keys(hooks).sort()).toEqual(
    ['Notification', 'PreToolUse', 'Stop', 'StopFailure', 'UserPromptSubmit'].sort()
  )

  expect((await setup.disconnect()).state).toBe('disconnected')
  expect(await readFile(path, 'utf8')).toBe(ORIGINAL)
  expect(await readdir(dir)).toEqual(['settings.json'])
})

test.each(['{}', '{"hooks":{}}', '{ "hooks": { "Stop": [] } }'])('restores %s exactly', async (text) => {
  await writeFile(path, text)
  await setup.connect()
  await setup.disconnect()
  expect(await readFile(path, 'utf8')).toBe(text)
})

test('connecting twice adds the hooks once and still restores the original', async () => {
  await writeFile(path, ORIGINAL)
  await setup.connect()
  const once = await readFile(path, 'utf8')
  await setup.connect()
  expect(await readFile(path, 'utf8')).toBe(once)
  await setup.disconnect()
  expect(await readFile(path, 'utf8')).toBe(ORIGINAL)
})

test('undo keeps changes made after connecting', async () => {
  await writeFile(path, ORIGINAL)
  await setup.connect()
  await writeFile(path, JSON.stringify({ ...(await read()), theme: 'light' }))
  await setup.disconnect()
  expect(await read()).toEqual({
    theme: 'light',
    list: [1, 2],
    hooks: { Stop: [{ hooks: [userHook] }], PreToolUse: [] }
  })
})

test('creates a missing file, and undo removes it', async () => {
  expect((await setup.connect()).state).toBe('connected')
  await setup.disconnect()
  expect(await readdir(dir)).toEqual([])
})

test('replaces hooks that have an old port or token', async () => {
  await createClaudeSetup({ port: 8888, token: 'old', path }).connect()
  expect((await setup.status()).state).toBe('outdated')
  expect((await setup.connect()).state).toBe('connected')
  expect((await read()).hooks.Stop).toHaveLength(1)
})

test('notices a missing hook', async () => {
  await setup.connect()
  const settings = await read()
  delete settings.hooks.Notification
  await writeFile(path, JSON.stringify(settings))
  expect((await setup.status()).state).toBe('outdated')
})

test.each(['{ "theme": ', '[]', '{ "hooks": [] }', '{ "hooks": { "Stop": {} } }'])(
  'leaves a file it cannot understand alone: %s',
  async (text) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await writeFile(path, text)
    expect((await setup.connect()).error).toBeTruthy()
    expect(await readFile(path, 'utf8')).toBe(text)
    expect((await readdir(dir)).filter((name) => name.endsWith('tmp'))).toEqual([])
  }
)

test('reports when Claude is set to ignore hooks', async () => {
  await writeFile(path, '{ "disableAllHooks": true }')
  expect((await setup.connect()).hooksDisabled).toBe(true)
})
