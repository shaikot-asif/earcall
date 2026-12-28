export interface TokenUsage {
  /** New input that was not cached. */
  input: number
  output: number
  cacheWrite: number
  /** Input reused from the cache. It costs far less than new input. */
  cacheRead: number
}

export const totalTokens = (usage: TokenUsage): number =>
  usage.input + usage.output + usage.cacheWrite + usage.cacheRead

/** 950, 12.3k, 1.2M */
export function formatTokens(count: number): string {
  if (count < 1000) return String(count)
  if (count < 999_950) return `${(count / 1000).toFixed(1)}k`
  return `${(count / 1_000_000).toFixed(1)}M`
}

/** 8s, 2m 5s, 1h 3m */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/** One line for a notification, or undefined when nothing is known. */
export function usageSummary(usage?: TokenUsage, durationMs?: number): string | undefined {
  const parts: string[] = []
  if (usage) {
    const cached = usage.cacheRead ? ` (${formatTokens(usage.cacheRead)} from cache)` : ''
    parts.push(`${formatTokens(totalTokens(usage))} tokens${cached}`)
  }
  if (durationMs !== undefined) parts.push(formatDuration(durationMs))
  return parts.length ? parts.join(' · ') : undefined
}
