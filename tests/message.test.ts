import { expect, test } from 'vitest'
import { alertText, projectName } from '../src/main/alerts/message'
import type { AgentEvent } from '../src/shared/events'

const event: AgentEvent = {
  agent: 'claude',
  type: 'done',
  sessionId: 's1',
  projectDir: 'F:\\project\\my-app',
  time: 0
}

test.each([
  ['F:\\project\\my-app', 'my-app'],
  ['/Users/me/my-app/', 'my-app'],
  ['/', '/']
])('names the project for %s', (dir, name) => expect(projectName(dir)).toBe(name))

test('speaks the done message', () => {
  expect(alertText(event)?.spoken).toBe('Boss, your response is ready in my-app.')
})

test('names the agent that needs input', () => {
  expect(alertText({ ...event, agent: 'codex', type: 'needs-input' })?.spoken).toBe(
    'Boss, Codex needs your input in my-app.'
  )
})

test('stays silent when a prompt starts', () => {
  expect(alertText({ ...event, type: 'started' })).toBeNull()
})
