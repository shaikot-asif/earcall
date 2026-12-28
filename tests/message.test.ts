import { expect, test } from 'vitest'
import { alertText } from '../src/main/alerts/message'
import type { AgentEvent } from '../src/shared/events'
import { projectName } from '../src/shared/project'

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

test('says when background work is still running', () => {
  expect(alertText({ ...event, backgroundTasks: 1 })?.spoken).toContain('still running')
})

test('shortens a long reply to one line', () => {
  const body = alertText({ ...event, message: `First\n\n${'word '.repeat(100)}` })?.body ?? ''
  expect(body).toMatch(/^First word .*…$/)
  expect(body.length).toBeLessThanOrEqual(200)
})
