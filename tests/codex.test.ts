import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { parseCodexEvent } from '../src/main/agents/codex/parse'
import { startEventServer } from '../src/main/server/server'
import { createCodexSetup } from '../src/main/setup/codex'
import type { AgentEvent } from '../src/shared/events'

const token = 'a'.repeat(64)
const base = { session_id: 's1', turn_id: 't1', cwd: 'F:\\work\\my-app', transcript_path: 'x.jsonl' }
const parse = (extra: object) => parseCodexEvent({ ...base, ...extra }, 5)

test('reads the start and end of a response', () => {
  const common = { agent: 'codex', sessionId: 's1', promptId: 't1', projectDir: base.cwd, time: 5 }
  expect(parse({ hook_event_name: 'UserPromptSubmit', prompt: 'hi' })).toEqual({
    ...common,
    type: 'started'
  })
  expect(parse({ hook_event_name: 'Stop', last_assistant_message: 'All fixed' })).toEqual({
    ...common,
    type: 'done',
    message: 'All fixed'
  })
  expect(parse({ hook_event_name: 'Stop', last_assistant_message: null })?.message).toBeUndefined()
})

test('reads approval requests', () => {
  const ask = (tool_input: unknown) =>
    parse({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input })
  expect(ask({ description: 'Install packages' })).toMatchObject({
    type: 'needs-input',
    message: 'Install packages'
  })
  expect(ask({ description: null })?.message).toBe('Asking to use Bash.')
  expect(ask(null)?.message).toBe('Asking to use Bash.')
})

test('ignores subagent prompts and other hooks', () => {
  expect(parse({ hook_event_name: 'UserPromptSubmit', agent_id: 'a1' })).toBeNull()
  expect(parse({ hook_event_name: 'SubagentStop' })).toBeNull()
  expect(() => parseCodexEvent({ hook_event_name: 'Stop' })).toThrow('session_id')
})

let dir: string
let path: string
let scriptDir: string
let isApproved: boolean
const approved = { get: () => isApproved, set: (value: boolean) => void (isApproved = value) }
const create = (port = 7777, platform = process.platform) =>
  createCodexSetup({ port, token, path, scriptDir, approved, platform })
const readHooks = async () => JSON.parse(await readFile(path, 'utf8')).hooks

beforeEach(async () => {
  isApproved = false
  // The space checks quoting. macOS keeps app data in "Application Support".
  dir = await mkdtemp(join(tmpdir(), 'assistant codex-'))
  scriptDir = join(dir, 'app data')
  path = join(dir, 'codex', 'hooks.json')
  await mkdir(scriptDir)
  await mkdir(join(dir, 'codex'))
})
afterEach(() => rm(dir, { recursive: true, maxRetries: 5 }))

test('connects next to existing hooks, and undo restores the file exactly', async () => {
  const original = '{"description":"mine", "hooks":{"Stop":[{"hooks":[{"type":"command","command":"x"}]}]}}'
  await writeFile(path, original)
  const setup = create()
  expect((await setup.connect()).state).toBe('unapproved')
  const hooks = await readHooks()
  expect(Object.keys(hooks).sort()).toEqual(['PermissionRequest', 'Stop', 'UserPromptSubmit'])
  expect(hooks.Stop).toHaveLength(2)
  expect(await readFile(path, 'utf8')).not.toContain(token)
  expect((await setup.disconnect()).state).toBe('disconnected')
  expect(await readFile(path, 'utf8')).toBe(original)
})

test('a new port changes the script but not the approved command', async () => {
  await create(7777).connect()
  const before = await readFile(path, 'utf8')
  const moved = create(8888)
  expect((await moved.status()).state).toBe('unapproved')
  await moved.refresh()
  expect(await readFile(path, 'utf8')).toBe(before)
  expect(await readFile(join(scriptDir, 'earcall-codex-hook.conf'), 'utf8')).toContain(':8888/')
})

test('waits for approval again after the hooks are removed or changed', async () => {
  const setup = create()
  await setup.connect()
  isApproved = true
  expect((await setup.status()).state).toBe('connected')
  expect((await setup.connect()).state).toBe('connected')

  const { Stop: _stop, ...others } = await readHooks()
  await writeFile(path, JSON.stringify({ hooks: others }))
  expect((await setup.status()).state).toBe('outdated')
  expect((await setup.connect()).state).toBe('unapproved')

  isApproved = true
  await setup.disconnect()
  expect((await setup.connect()).state).toBe('unapproved')
})

test("notices the approval in Codex's settings", async () => {
  const config = join(dir, 'codex', 'config.toml')
  const setup = create()
  await setup.connect()
  await writeFile(config, 'trusted_hash = "sha256:0123"')
  expect((await setup.status()).state).toBe('unapproved')

  // Fingerprints Codex itself stored for this exact command.
  const command =
    'C:\\WINDOWS\\System32\\cmd.exe /d /c "C:\\Users\\user\\AppData\\Roaming\\assistant\\assistant-codex-hook.cmd"'
  const fingerprint = (event_name: string, line: string) =>
    createHash('sha256')
      .update(JSON.stringify({ event_name, hooks: [{ async: false, command: line, timeout: 5, type: 'command' }] }))
      .digest('hex')
  expect(fingerprint('stop', command)).toBe('0f10de89e3e33e04d40717076d6b0e168109159fd036c33a8c2a05cbaeea68f5')

  const ours = (await readHooks()).Stop[0].hooks[0].command
  const events = ['user_prompt_submit', 'stop', 'permission_request']
  await writeFile(config, events.map((event) => `trusted_hash = "sha256:${fingerprint(event, ours)}"`).join('\n'))
  expect((await setup.status()).state).toBe('approved')
})

test('offers an update when the script has its old name', async () => {
  await create().connect()
  const text = await readFile(path, 'utf8')
  await writeFile(path, text.replaceAll('earcall-codex-hook', 'assistant-codex-hook'))
  isApproved = true
  expect((await create().status()).state).toBe('outdated')
  expect((await create().connect()).state).toBe('unapproved')
  expect((await readHooks()).Stop).toHaveLength(1)
})

test('does nothing until connected, and explains when Codex is missing', async () => {
  await create().refresh()
  expect(await readdir(scriptDir)).toEqual([])
  await rm(join(dir, 'codex'), { recursive: true })
  expect((await create().connect()).error).toContain('Codex was not found')
})

test('quotes the macOS command', async () => {
  scriptDir = join(dir, "it's here")
  await mkdir(scriptDir)
  await create(7777, 'darwin').connect()
  const { command } = (await readHooks()).Stop[0].hooks[0]
  expect(command).toMatch(/^\/bin\/sh '.*it'\\''s here.earcall-codex-hook\.sh'$/)
})

/** Runs the hook the way Codex does. */
async function runHook(command: string, shell: string, input: string) {
  const checked = `${command}\nif ($?) { exit 0 }\nif ($LASTEXITCODE) { exit $LASTEXITCODE }\nexit 1`
  const [program, args] =
    shell === 'powershell'
      ? ['powershell.exe', ['-NoProfile', '-Command', checked]]
      : shell === 'cmd'
        ? ['cmd.exe', ['/C', `"${command}"`]]
        : ['/bin/sh', ['-c', command]]
  const child = spawn(program as string, args as string[], {
    windowsHide: true,
    windowsVerbatimArguments: shell === 'cmd'
  })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  child.stdin.end(input)
  const code = await new Promise((resolve) => child.on('close', resolve))
  return { code, output }
}

test.each(process.platform === 'win32' ? ['powershell', 'cmd'] : ['sh'])(
  'delivers a message through %s, and stays silent when the app is closed',
  async (shell) => {
    const events: AgentEvent[] = []
    const server = await startEventServer({ port: 0, token, onEvent: (event) => events.push(event) })
    const setup = create(server.port)
    await setup.connect()
    const { command } = (await readHooks()).Stop[0].hooks[0]
    const message = 'Done ✓ বাংলা "quoted" %PATH%'
    const input = JSON.stringify({ ...base, hook_event_name: 'Stop', last_assistant_message: message })
    const silent = { code: 0, output: '' }

    expect(await runHook(command, shell, input)).toEqual(silent)
    expect(events).toMatchObject([{ agent: 'codex', type: 'done', message, projectDir: base.cwd }])
    await server.close()
    expect(await runHook(command, shell, input)).toEqual(silent)
  },
  20_000
)
