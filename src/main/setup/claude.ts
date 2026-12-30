import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHooksFile, type AgentSetup } from './hooks-file'

const NEEDS_INPUT_MATCHER =
  'permission_prompt|elicitation_dialog|elicitation_url_dialog|agent_needs_input'

export interface ClaudeSetupOptions {
  port: number
  token: string
  path?: string
}

export function claudeSettingsPath(): string {
  return join(process.env['CLAUDE_CONFIG_DIR'] || join(homedir(), '.claude'), 'settings.json')
}

/** Claude Code can post its hooks straight to the app. */
export function createClaudeSetup({ port, token, path }: ClaudeSetupOptions): AgentSetup {
  return createHooksFile({
    path: path ?? claudeSettingsPath(),
    hook: {
      type: 'http',
      url: `http://127.0.0.1:${port}/v1/events/claude`,
      headers: { Authorization: `Bearer ${token}` },
      timeout: 5
    },
    events: {
      UserPromptSubmit: undefined,
      Stop: undefined,
      StopFailure: undefined,
      Notification: NEEDS_INPUT_MATCHER
    },
    // Matches any port, in case it has changed since.
    isOurs: ({ type, url }) =>
      type === 'http' &&
      typeof url === 'string' &&
      /^http:\/\/127\.0\.0\.1:\d+\/v1\/events\/claude$/.test(url)
  })
}
