import { AGENT_NAMES } from '../shared/agents'
import type { AgentEvent } from '../shared/events'
import type { HistoryEntry } from '../shared/history'
import { projectName } from '../shared/project'
import { fillMessage, type Settings } from '../shared/settings'
import { usageSummary } from '../shared/usage'
import type { PromptUsage, UsageQuery } from './agents/claude/usage'
import { alertFor } from './alerts/message'

export interface EventHandlerDeps {
  settings(): Settings
  speak(text: string): void
  notify(title: string, body: string, projectDir: string): void
  readUsage(query: UsageQuery): Promise<PromptUsage>
  addHistory(entry: HistoryEntry): Promise<void>
}

export function createEventHandler(deps: EventHandlerDeps): (event: AgentEvent) => Promise<void> {
  /** The latest prompt in each session. */
  const prompts = new Map<string, { promptId?: string; time: number }>()

  return async (event) => {
    const session = `${event.agent}:${event.sessionId}`
    if (event.type === 'started') {
      const known = prompts.get(session)
      // Messages sent while a prompt is running repeat its ID. The first one is the real start.
      if (event.promptId && known?.promptId === event.promptId) return
      prompts.set(session, { promptId: event.promptId, time: event.time })
      return
    }

    const alert = alertFor(event)
    if (!alert) return
    const settings = deps.settings()
    const alertsOn = settings.agents[event.agent]
    const names = { agent: AGENT_NAMES[event.agent], project: projectName(event.projectDir) }
    // Speak straight away. The notification waits a moment for the token count.
    if (alertsOn && settings.voice.enabled) deps.speak(fillMessage(settings, alert.kind, names))
    if (event.type === 'needs-input') {
      if (alertsOn) deps.notify(alert.title, alert.body, event.projectDir)
      return
    }

    let found: PromptUsage = {}
    if (event.transcriptPath && event.promptId) {
      const { transcriptPath, promptId, message } = event
      try {
        found = await deps.readUsage({ transcriptPath, promptId, message })
      } catch (error) {
        console.error('[usage] could not read the transcript:', error)
      }
    }
    const prompt = prompts.get(session)
    // The transcript knows the start even if the app was opened partway through.
    const startedAt =
      found.startedAt ?? (prompt?.promptId === event.promptId ? prompt?.time : undefined)
    const durationMs = startedAt === undefined ? undefined : Math.max(0, event.time - startedAt)
    const { usage } = found

    if (alertsOn) {
      const summary = usageSummary(usage, durationMs)
      deps.notify(alert.title, summary ? `${alert.body}\n${summary}` : alert.body, event.projectDir)
    }
    const { time, agent, type, projectDir } = event
    await deps.addHistory({ time, agent, type, projectDir, usage, durationMs })
  }
}
