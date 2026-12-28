import type { AgentEvent } from '../shared/events'
import type { HistoryEntry } from '../shared/history'
import { usageSummary, type TokenUsage } from '../shared/usage'
import type { UsageQuery } from './agents/claude/usage'
import { alertText } from './alerts/message'

export interface EventHandlerDeps {
  speak(text: string): void
  notify(title: string, body: string, projectDir: string): void
  readUsage(query: UsageQuery): Promise<TokenUsage | undefined>
  addHistory(entry: HistoryEntry): Promise<void>
}

export function createEventHandler(deps: EventHandlerDeps): (event: AgentEvent) => Promise<void> {
  /** The latest prompt in each session. */
  const prompts = new Map<string, { promptId?: string; time: number }>()

  return async (event) => {
    const session = `${event.agent}:${event.sessionId}`
    if (event.type === 'started') {
      prompts.set(session, { promptId: event.promptId, time: event.time })
      return
    }

    const text = alertText(event)
    if (!text) return
    // Speak straight away. The notification waits a moment for the token count.
    deps.speak(text.spoken)
    if (event.type === 'needs-input') {
      deps.notify(text.title, text.body, event.projectDir)
      return
    }

    const prompt = prompts.get(session)
    const startedAt = prompt && prompt.promptId === event.promptId ? prompt.time : undefined
    const durationMs = startedAt === undefined ? undefined : event.time - startedAt

    let usage: TokenUsage | undefined
    if (event.transcriptPath && event.promptId) {
      const { transcriptPath, promptId, message } = event
      try {
        usage = await deps.readUsage({ transcriptPath, promptId, message, startedAt })
      } catch (error) {
        console.error('[usage] could not read the transcript:', error)
      }
    }

    const summary = usageSummary(usage, durationMs)
    deps.notify(text.title, summary ? `${text.body}\n${summary}` : text.body, event.projectDir)
    const { time, agent, type, projectDir } = event
    await deps.addHistory({ time, agent, type, projectDir, usage, durationMs })
  }
}
