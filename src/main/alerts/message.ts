import type { Agent, AgentEvent } from '../../shared/events'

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

/** Returns null for events that should stay silent. */
export function alertText(event: AgentEvent): AlertText | null {
  const project = projectName(event.projectDir)
  const agent = AGENT_NAMES[event.agent]
  switch (event.type) {
    case 'started':
      return null
    case 'done':
      return {
        title: `${agent} is done`,
        body: event.message ?? `Your response is ready in ${project}.`,
        spoken: `Boss, your response is ready in ${project}.`
      }
    case 'needs-input':
      return {
        title: `${agent} needs you`,
        body: event.message ?? `Waiting for your input in ${project}.`,
        spoken: `Boss, ${agent} needs your input in ${project}.`
      }
    case 'failed':
      return {
        title: `${agent} stopped with an error`,
        body: event.message ?? `Something went wrong in ${project}.`,
        spoken: `Boss, ${agent} hit an error in ${project}.`
      }
  }
}
