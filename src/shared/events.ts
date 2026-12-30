export const AGENTS = ['claude', 'codex'] as const
export const EVENT_TYPES = ['started', 'done', 'needs-input', 'failed'] as const

export type Agent = (typeof AGENTS)[number]
export type EventType = (typeof EVENT_TYPES)[number]

/** The one event shape the app uses, whichever agent it came from. */
export interface AgentEvent {
  agent: Agent
  type: EventType
  sessionId: string
  projectDir: string
  message?: string
  /** Background tasks still running when the agent finished its response. */
  backgroundTasks?: number
  /** Identifies the prompt this event belongs to. */
  promptId?: string
  /** The agent's own session log, used to count tokens. */
  transcriptPath?: string
  /** Sent by the test script, not by a real agent. */
  isTest?: boolean
  /** When the app received the event, in milliseconds since the epoch. */
  time: number
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return allowed.includes(value as T)
}

/** Validates an untrusted request body. Throws an Error that says what is wrong. */
export function parseAgentEvent(body: unknown, now = Date.now()): AgentEvent {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new Error('body must be a JSON object')
  }
  const { agent, type, sessionId, projectDir, message } = body as Record<string, unknown>
  if (!oneOf(AGENTS, agent)) throw new Error(`agent must be one of: ${AGENTS.join(', ')}`)
  if (!oneOf(EVENT_TYPES, type)) throw new Error(`type must be one of: ${EVENT_TYPES.join(', ')}`)
  if (typeof sessionId !== 'string' || !sessionId) throw new Error('sessionId must be a string')
  if (typeof projectDir !== 'string' || !projectDir) throw new Error('projectDir must be a string')
  if (message !== undefined && typeof message !== 'string') throw new Error('message must be a string')
  return { agent, type, sessionId, projectDir, message, time: now }
}
