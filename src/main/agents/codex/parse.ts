import type { AgentEvent } from '../../../shared/events'

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined

/** Turns a Codex hook payload into an event. Returns null for hooks the app ignores. */
export function parseCodexEvent(body: unknown, now = Date.now()): AgentEvent | null {
  if (typeof body !== 'object' || body === null) throw new Error('body must be a JSON object')
  const hook = body as Record<string, unknown>
  const sessionId = text(hook['session_id'])
  const projectDir = text(hook['cwd'])
  if (!sessionId || !projectDir) throw new Error('session_id and cwd are required')
  // No transcript path: Codex says its format may change, so its tokens aren't counted yet.
  const base = {
    agent: 'codex',
    sessionId,
    projectDir,
    time: now,
    promptId: text(hook['turn_id'])
  } as const

  switch (hook['hook_event_name']) {
    case 'UserPromptSubmit':
      // Subagents share the main session's ID, and would replace its start time.
      return hook['agent_id'] ? null : { ...base, type: 'started' }
    case 'Stop':
      return { ...base, type: 'done', message: text(hook['last_assistant_message']) }
    case 'PermissionRequest': {
      const input = hook['tool_input'] as { description?: unknown } | null | undefined
      const tool = text(hook['tool_name'])
      const message = text(input?.description) ?? (tool && `Asking to use ${tool}.`)
      return { ...base, type: 'needs-input', message }
    }
    default:
      return null
  }
}
