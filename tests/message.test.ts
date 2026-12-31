import { expect, test } from 'vitest'
import { alertFor } from '../src/main/alerts/message'
import type { AgentEvent } from '../src/shared/events'
import { projectName } from '../src/shared/project'
import { cleanSettings, DEFAULT_SETTINGS, fillMessage } from '../src/shared/settings'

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

const names = { agent: 'Codex', project: 'my-app' }

test('speaks the default messages', () => {
  expect(fillMessage(DEFAULT_SETTINGS, 'done', names)).toBe('Boss, your Codex response is ready in my-app.')
  expect(fillMessage(DEFAULT_SETTINGS, 'needsInput', names)).toBe(
    'Boss, Codex needs your input in my-app.'
  )
})

test('speaks a custom message, and the default when it is blank', () => {
  const messages = { ...DEFAULT_SETTINGS.messages, done: '{agent}: {project}, {project} {other}', failed: '  ' }
  const settings = { ...DEFAULT_SETTINGS, messages }
  expect(fillMessage(settings, 'done', { agent: 'Codex', project: '$& {agent}' })).toBe(
    'Codex: $& {agent}, $& {agent} {other}'
  )
  expect(fillMessage(settings, 'failed', names)).toBe('Boss, Codex hit an error in my-app.')
})

test('repairs damaged settings', () => {
  expect(cleanSettings(undefined)).toEqual(DEFAULT_SETTINGS)
  const cleaned = cleanSettings({ agents: { codex: false, claude: 'x' }, voice: { rate: 99 }, messages: { done: 5 } })
  expect(cleaned.agents).toEqual({ claude: true, codex: false })
  expect(cleanSettings({ theme: 'pink' }).theme).toBe('dark')
  expect(cleanSettings({ theme: 'light' }).theme).toBe('light')
  expect(cleaned.voice.rate).toBe(2)
  expect(cleaned.voice.pauseMedia).toBe(true)
  expect(cleanSettings({ voice: { pauseMedia: false } }).voice.pauseMedia).toBe(false)
  expect(cleaned.messages.done).toBe('')
})

test('stays silent when a prompt starts', () => {
  expect(alertFor({ ...event, type: 'started' })).toBeNull()
})

test('says when background work is still running', () => {
  expect(alertFor({ ...event, backgroundTasks: 1 })?.kind).toBe('background')
})

test('shortens a long reply to one line', () => {
  const body = alertFor({ ...event, message: `First\n\n${'word '.repeat(100)}` })?.body ?? ''
  expect(body).toMatch(/^First word .*…$/)
  expect(body.length).toBeLessThanOrEqual(200)
})
