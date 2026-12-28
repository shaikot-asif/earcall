import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startEventServer, type EventServer } from '../src/main/server/server'

const token = 'secret'
const event = { agent: 'claude', type: 'done', sessionId: 's1', projectDir: '/work/my-app' }
const onEvent = vi.fn()
let server: EventServer

beforeEach(async () => {
  onEvent.mockReset()
  server = await startEventServer({ port: 0, token, onEvent })
})
afterEach(() => server.close())

function send(body: string, init: RequestInit = {}, path = '/v1/events/test'): Promise<Response> {
  return fetch(`http://127.0.0.1:${server.port}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body,
    ...init
  })
}

test('accepts a valid event and passes it on', async () => {
  expect((await send(JSON.stringify(event))).status).toBe(202)
  expect(onEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(event))
})

const badHeaders: Record<string, string>[] = [{}, { authorization: 'Bearer wrong' }]
test.each(badHeaders)('rejects bad credentials %o', async (headers) => {
  expect((await send(JSON.stringify(event), { headers })).status).toBe(401)
  expect(onEvent).not.toHaveBeenCalled()
})

test.each([
  ['broken JSON', '{'],
  ['a non-object', '[]'],
  ['an unknown agent', JSON.stringify({ ...event, agent: 'other' })],
  ['an unknown type', JSON.stringify({ ...event, type: 'other' })],
  ['a missing project', JSON.stringify({ ...event, projectDir: undefined })]
])('rejects %s', async (_name, body) => {
  expect((await send(body)).status).toBe(400)
  expect(onEvent).not.toHaveBeenCalled()
})

test('rejects an oversized body', async () => {
  expect((await send('x'.repeat(1024 * 1024 + 1))).status).toBe(413)
})

test('rejects unknown paths and methods', async () => {
  expect((await send('{}', {}, '/nope')).status).toBe(404)
  expect((await send('', { method: 'GET', body: undefined })).status).toBe(405)
})

test('keeps running when the event handler throws', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  onEvent.mockImplementationOnce(() => {
    throw new Error('boom')
  })
  expect((await send(JSON.stringify(event))).status).toBe(202)
  expect((await send(JSON.stringify(event))).status).toBe(202)
  log.mockRestore()
})

test('reports a port that is already in use', async () => {
  await expect(startEventServer({ port: server.port, token, onEvent })).rejects.toMatchObject({
    code: 'EADDRINUSE'
  })
})
