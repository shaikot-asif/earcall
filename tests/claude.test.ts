import { expect, test } from 'vitest'
import { parseClaudeEvent } from '../src/main/agents/claude/parse'
import promptSubmit from './fixtures/claude/prompt-submit.json'
import stopBackground from './fixtures/claude/stop-background.json'
import stopFailure from './fixtures/claude/stop-failure.json'
import stop from './fixtures/claude/stop.json'

// The fixtures are real Claude Code payloads with IDs and paths replaced.
const base = {
  agent: 'claude',
  sessionId: stop.session_id,
  projectDir: stop.cwd,
  promptId: stop.prompt_id,
  transcriptPath: stop.transcript_path,
  time: 5
}

test('reads a submitted prompt, without keeping its text', () => {
  expect(parseClaudeEvent(promptSubmit, 5)).toEqual({ ...base, type: 'started' })
})

test('reads a finished response', () => {
  expect(parseClaudeEvent(stop, 5)).toEqual({
    ...base,
    type: 'done',
    message: 'hello',
    backgroundTasks: 0
  })
})

test('counts background tasks that are still running', () => {
  expect(parseClaudeEvent(stopBackground)).toMatchObject({ type: 'done', backgroundTasks: 1 })
})

test('reads a failed response', () => {
  expect(parseClaudeEvent(stopFailure)).toMatchObject({
    type: 'failed',
    message: expect.stringContaining('no-such-model-xyz')
  })
})

// Written from the hooks documentation, not captured.
const notification = {
  session_id: 's1',
  cwd: '/work/my-app',
  hook_event_name: 'Notification',
  message: 'Claude needs your permission'
}

test('alerts when Claude is waiting for permission', () => {
  expect(
    parseClaudeEvent({ ...notification, notification_type: 'permission_prompt' })
  ).toMatchObject({ type: 'needs-input', message: 'Claude needs your permission' })
})

test.each(['idle_prompt', 'auth_success', undefined])('ignores notification %s', (type) => {
  expect(parseClaudeEvent({ ...notification, notification_type: type })).toBeNull()
})

test('ignores subagents finishing', () => {
  expect(parseClaudeEvent({ ...stop, hook_event_name: 'SubagentStop' })).toBeNull()
})

test.each([null, 'text', {}])('rejects %o', (body) => {
  expect(() => parseClaudeEvent(body)).toThrow()
})
