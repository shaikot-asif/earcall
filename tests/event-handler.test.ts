import { beforeEach, expect, test, vi } from 'vitest'
import { createEventHandler } from '../src/main/event-handler'
import type { AgentEvent } from '../src/shared/events'
import { DEFAULT_SETTINGS } from '../src/shared/settings'

const usage = { input: 100, output: 400, cacheWrite: 500, cacheRead: 2000 }
const deps = {
  settings: vi.fn(),
  speak: vi.fn(),
  notify: vi.fn(),
  readUsage: vi.fn(),
  addHistory: vi.fn()
}
let handle: (event: AgentEvent) => Promise<void>

const base = {
  agent: 'claude',
  sessionId: 's1',
  projectDir: '/work/my-app',
  promptId: 'p1',
  transcriptPath: '/t.jsonl'
} as const

beforeEach(() => {
  vi.resetAllMocks()
  deps.settings.mockReturnValue(DEFAULT_SETTINGS)
  deps.readUsage.mockResolvedValue({ usage })
  handle = createEventHandler(deps)
})

test('reports and records tokens and duration', async () => {
  await handle({ ...base, type: 'started', time: 1000 })
  expect(deps.speak).not.toHaveBeenCalled()
  await handle({ ...base, type: 'done', message: 'All fixed', time: 9000 })
  expect(deps.notify).toHaveBeenCalledExactlyOnceWith(
    'Claude is done',
    'All fixed\n3.0k tokens (2.0k from cache) · 8s',
    '/work/my-app'
  )
  // The reply itself must not be stored.
  expect(deps.addHistory).toHaveBeenCalledExactlyOnceWith({
    time: 9000,
    agent: 'claude',
    type: 'done',
    projectDir: '/work/my-app',
    usage,
    durationMs: 8000
  })
})

test('speaks before the token count is known', async () => {
  deps.readUsage.mockReturnValue(new Promise(() => {}))
  void handle({ ...base, type: 'done', time: 1 })
  expect(deps.speak).toHaveBeenCalledOnce()
  expect(deps.notify).not.toHaveBeenCalled()
})

test('still alerts when the transcript cannot be read', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  deps.readUsage.mockRejectedValue(new Error('gone'))
  await handle({ ...base, type: 'done', time: 1 })
  expect(deps.notify).toHaveBeenCalledOnce()
  expect(deps.addHistory).toHaveBeenCalledOnce()
  log.mockRestore()
})

test('gives no duration when the start belongs to another prompt', async () => {
  await handle({ ...base, promptId: 'p0', type: 'started', time: 1000 })
  await handle({ ...base, type: 'done', time: 9000 })
  expect(deps.addHistory.mock.lastCall?.[0].durationMs).toBeUndefined()
})

test('does not record requests for input', async () => {
  await handle({ ...base, type: 'needs-input', time: 1 })
  expect(deps.notify).toHaveBeenCalledOnce()
  expect(deps.addHistory).not.toHaveBeenCalled()
})

test('keeps the first start when a message arrives while a prompt is running', async () => {
  await handle({ ...base, type: 'started', time: 1000 })
  await handle({ ...base, type: 'started', time: 8000 })
  await handle({ ...base, type: 'done', time: 9000 })
  expect(deps.addHistory.mock.lastCall?.[0].durationMs).toBe(8000)
})

test('prefers the start time in the transcript', async () => {
  deps.readUsage.mockResolvedValue({ usage, startedAt: 500 })
  await handle({ ...base, type: 'done', time: 9000 })
  expect(deps.addHistory.mock.lastCall?.[0].durationMs).toBe(8500)
})

test('records history but stays silent when an agent is turned off', async () => {
  deps.settings.mockReturnValue({ ...DEFAULT_SETTINGS, agents: { claude: false, codex: true } })
  await handle({ ...base, type: 'done', time: 1 })
  await handle({ ...base, type: 'needs-input', time: 2 })
  expect(deps.speak).not.toHaveBeenCalled()
  expect(deps.notify).not.toHaveBeenCalled()
  expect(deps.addHistory).toHaveBeenCalledOnce()
})

test('shows a notification without speaking when the voice is off', async () => {
  const voice = { ...DEFAULT_SETTINGS.voice, enabled: false }
  deps.settings.mockReturnValue({ ...DEFAULT_SETTINGS, voice })
  await handle({ ...base, type: 'done', time: 1 })
  expect(deps.speak).not.toHaveBeenCalled()
  expect(deps.notify).toHaveBeenCalledOnce()
})
