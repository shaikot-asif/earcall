import type { AgentEvent } from '../../../shared/events'

/** Notifications that mean Claude is blocked on the user. `idle_prompt` would repeat "done". */
const NEEDS_INPUT = new Set([
  'permission_prompt',
  'elicitation_dialog',
  'elicitation_url_dialog',
  'agent_needs_input'
])

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined

function countRunning(tasks: unknown): number {
  if (!Array.isArray(tasks)) return 0
  return tasks.filter((task: { status?: unknown } | null) => task?.status === 'running').length
}

/** Turns a Claude Code hook payload into an event. Returns null for hooks the app ignores. */
export function parseClaudeEvent(body: unknown, now = Date.now()): AgentEvent | null {
  if (typeof body !== 'object' || body === null) throw new Error('body must be a JSON object')
  const hook = body as Record<string, unknown>
  const sessionId = text(hook['session_id'])
  const projectDir = text(hook['cwd'])
  if (!sessionId || !projectDir) throw new Error('session_id and cwd are required')
  const base = {
    agent: 'claude',
    sessionId,
    projectDir,
    time: now,
    promptId: text(hook['prompt_id']),
    transcriptPath: text(hook['transcript_path'])
  } as const

  switch (hook['hook_event_name']) {
    case 'UserPromptSubmit':
      return { ...base, type: 'started' }
    case 'Stop':
      return {
        ...base,
        type: 'done',
        message: text(hook['last_assistant_message']),
        backgroundTasks: countRunning(hook['background_tasks'])
      }
    case 'StopFailure':
      return {
        ...base,
        type: 'failed',
        message: text(hook['last_assistant_message']) ?? text(hook['error'])
      }
    case 'Notification':
      if (!NEEDS_INPUT.has(String(hook['notification_type']))) return null
      return { ...base, type: 'needs-input', message: text(hook['message']) }
    default:
      return null
  }
}
