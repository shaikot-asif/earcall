import type { Agent, AgentEvent } from '../../shared/events'

const MAX_BODY_LENGTH = 200

export interface AlertText {
  title: string
  body: string
  spoken: string
}

const AGENT_NAMES: Record<Agent, string> = { claude: 'Claude', codex: 'Codex' }

/** Last folder name, for Windows and macOS paths alike. */
export function projectName(dir: string): string {
  return dir.split(/[\\/]+/).filter(Boolean).at(-1) ?? dir
}

function shorten(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > MAX_BODY_LENGTH ? `${line.slice(0, MAX_BODY_LENGTH - 1)}…` : line
}

/** Returns null for events that should stay silent. */
export function alertText(event: AgentEvent): AlertText | null {
  const project = projectName(event.projectDir)
  const agent = AGENT_NAMES[event.agent]
  const message = event.message && shorten(event.message)
  switch (event.type) {
    case 'started':
      return null
    case 'done':
      if (event.backgroundTasks) {
        return {
          title: `${agent} replied, with background work still running`,
          body: message || `Still working in ${project}.`,
          spoken: `Boss, ${agent} replied in ${project}, but background work is still running.`
        }
      }
      return {
        title: `${agent} is done`,
        body: message || `Your response is ready in ${project}.`,
        spoken: `Boss, your response is ready in ${project}.`
      }
    case 'needs-input':
      return {
        title: `${agent} needs you`,
        body: message || `Waiting for your input in ${project}.`,
        spoken: `Boss, ${agent} needs your input in ${project}.`
      }
    case 'failed':
      return {
        title: `${agent} stopped with an error`,
        body: message || `Something went wrong in ${project}.`,
        spoken: `Boss, ${agent} hit an error in ${project}.`
      }
  }
}
