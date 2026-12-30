import { AGENT_NAMES } from '../../shared/agents'
import type { AgentEvent } from '../../shared/events'
import { projectName } from '../../shared/project'
import type { MessageKind } from '../../shared/settings'

const MAX_BODY_LENGTH = 200

export interface Alert {
  /** Which spoken message to use. */
  kind: MessageKind
  title: string
  body: string
}

function shorten(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > MAX_BODY_LENGTH ? `${line.slice(0, MAX_BODY_LENGTH - 1)}…` : line
}

/** Returns null for events that should stay silent. */
export function alertFor(event: AgentEvent): Alert | null {
  const project = projectName(event.projectDir)
  const agent = AGENT_NAMES[event.agent]
  const message = event.message && shorten(event.message)
  switch (event.type) {
    case 'started':
      return null
    case 'done':
      return event.backgroundTasks
        ? {
            kind: 'background',
            title: `${agent} replied, with background work still running`,
            body: message || `Still working in ${project}.`
          }
        : {
            kind: 'done',
            title: `${agent} is done`,
            body: message || `Your ${agent} response is ready in ${project}.`
          }
    case 'needs-input':
      return {
        kind: 'needsInput',
        title: `${agent} needs you`,
        body: message || `Waiting for your input in ${project}.`
      }
    case 'failed':
      return {
        kind: 'failed',
        title: `${agent} stopped with an error`,
        body: message || `Something went wrong in ${project}.`
      }
  }
}
