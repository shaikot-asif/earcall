import { createHash, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { parseAgentEvent, type AgentEvent } from '../../shared/events'
import { parseClaudeEvent } from '../agents/claude/parse'
import { parseCodexEvent } from '../agents/codex/parse'

const MAX_BODY_BYTES = 10 * 1024 * 1024

/** Each route turns a request body into an event, or null if the app doesn't need it. */
const ROUTES = new Map<string, (body: unknown) => AgentEvent | null>([
  ['/v1/events/test', (body) => ({ ...parseAgentEvent(body), isTest: true })],
  ['/v1/events/claude', (body) => parseClaudeEvent(body)],
  ['/v1/events/codex', (body) => parseCodexEvent(body)]
])

export interface EventServerOptions {
  port: number
  token: string
  onEvent: (event: AgentEvent) => void
}

export interface EventServer {
  port: number
  close(): Promise<void>
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

function isAuthorized(req: IncomingMessage, token: string): boolean {
  const hash = (value: string): Buffer => createHash('sha256').update(value).digest()
  return timingSafeEqual(hash(req.headers.authorization ?? ''), hash(`Bearer ${token}`))
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'body is too large')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'body is not valid JSON')
  }
}

function reply(res: ServerResponse, status: number, body: object): void {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}

/** Like startEventServer, but moves on to the next port if one is taken or reserved. */
export async function startOnFreePort(options: EventServerOptions, attempts = 20): Promise<EventServer> {
  for (let port = options.port; ; port++) {
    try {
      return await startEventServer({ ...options, port })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const taken = code === 'EADDRINUSE' || code === 'EACCES'
      if (!taken || port + 1 >= options.port + attempts || port >= 65535) throw error
      console.warn(`[server] port ${port} is not available, trying the next one`)
    }
  }
}

/** Listens on 127.0.0.1 only. Rejects if the port is taken. */
export async function startEventServer(options: EventServerOptions): Promise<EventServer> {
  async function handle(req: IncomingMessage): Promise<AgentEvent | null> {
    if (!isAuthorized(req, options.token)) throw new HttpError(401, 'missing or wrong token')
    const parse = ROUTES.get(req.url ?? '')
    if (!parse) throw new HttpError(404, 'not found')
    if (req.method !== 'POST') throw new HttpError(405, 'use POST')
    const body = await readJson(req)
    try {
      return parse(body)
    } catch (error) {
      throw new HttpError(400, (error as Error).message)
    }
  }

  const server: Server = createServer((req, res) => {
    handle(req).then(
      (event) => {
        // Answer first: an agent must never wait for an alert. The reply is empty because
        // agents would read a body as instructions from the hook.
        res.writeHead(204).end()
        if (!event) return
        try {
          options.onEvent(event)
        } catch (error) {
          console.error('[server] event handler failed:', error)
        }
      },
      (error: unknown) => {
        const status = error instanceof HttpError ? error.status : 500
        if (status === 500) console.error('[server] request failed:', error)
        res.setHeader('connection', 'close')
        reply(res, status, { error: status === 500 ? 'internal error' : (error as Error).message })
      }
    )
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })

  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      })
  }
}
