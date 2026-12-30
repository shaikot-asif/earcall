import { chmod, copyFile, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import type { Connection } from '../../shared/settings'

type Json = Record<string, unknown>

/** Connects an agent to this app by adding hooks to a JSON file the agent reads. */
export interface AgentSetup {
  status(): Promise<Connection>
  connect(): Promise<Connection>
  disconnect(): Promise<Connection>
}

export interface HooksFileOptions {
  path: string
  /** The hook to add for each event. */
  hook: Json
  /** The events to add it to, with an optional matcher. */
  events: Record<string, string | undefined>
  /** Recognizes this app's hooks, including ones from an older setup. */
  isOurs(hook: Json): boolean
}

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readHooks(settings: Json): Json {
  const hooks = settings['hooks'] ?? {}
  if (!isObject(hooks)) throw new Error('The "hooks" section is not in a format this app knows.')
  return hooks
}

export function createHooksFile({ path, hook, events, isOurs }: HooksFileOptions): AgentSetup {
  const backupPath = `${path}.assistant-backup`
  const ours = (value: unknown): boolean => isObject(value) && isOurs(value)

  function hasOurs(settings: Json): boolean {
    return Object.values(readHooks(settings))
      .flatMap((groups) => (Array.isArray(groups) ? groups : []))
      .some((group) => isObject(group) && Array.isArray(group['hooks']) && group['hooks'].some(ours))
  }

  /** Copies the settings without this app's hooks, and without any containers that leaves empty. */
  function withoutOurs(settings: Json): Json {
    if (!hasOurs(settings)) return settings
    const kept: Json = {}
    for (const [event, groups] of Object.entries(readHooks(settings))) {
      if (!Array.isArray(groups)) {
        kept[event] = groups
        continue
      }
      const keptGroups = groups.flatMap((group: unknown) => {
        if (!isObject(group) || !Array.isArray(group['hooks'])) return [group]
        const hooks = group['hooks'].filter((hook) => !ours(hook))
        if (hooks.length === group['hooks'].length) return [group]
        return hooks.length ? [{ ...group, hooks }] : []
      })
      if (keptGroups.length || !groups.length) kept[event] = keptGroups
    }
    const { hooks: _hooks, ...rest } = settings
    return Object.keys(kept).length ? { ...settings, hooks: kept } : rest
  }

  function withOurs(settings: Json): Json {
    const clean = withoutOurs(settings)
    const hooks = { ...readHooks(clean) }
    for (const [event, matcher] of Object.entries(events)) {
      const groups = hooks[event] ?? []
      if (!Array.isArray(groups)) throw new Error(`The "${event}" hooks are not a list.`)
      hooks[event] = [...groups, matcher ? { matcher, hooks: [hook] } : { hooks: [hook] }]
    }
    return { ...clean, hooks }
  }

  /** Returns undefined if the file doesn't exist. */
  async function readText(file: string): Promise<string | undefined> {
    try {
      return await readFile(file, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
      throw error
    }
  }

  function parse(text: string | undefined): Json {
    if (text === undefined || !text.trim()) return {}
    let settings: unknown
    try {
      settings = JSON.parse(text.replace(/^\uFEFF/, ''))
    } catch {
      throw new Error('The file is not valid JSON, so it was left alone.')
    }
    if (!isObject(settings)) throw new Error('The file is not a JSON object, so it was left alone.')
    return settings
  }

  /** Replaces the file in one step, so a crash can't leave half a file behind. */
  async function replace(text: string): Promise<void> {
    // Dotfile managers often link this file. Write to the real one and keep the link.
    const target = await realpath(path).catch(() => path)
    const temporary = `${target}.assistant-tmp`
    try {
      await writeFile(temporary, text, { mode: 0o600 })
      const current = await stat(target).catch(() => undefined)
      if (current) await chmod(temporary, current.mode)
      await rename(temporary, target)
    } catch (error) {
      await rm(temporary, { force: true })
      throw error
    }
  }

  /** Writes JSON in the style of the text it replaces. */
  function format(settings: Json, like = ''): string {
    const indent = /^\{\r?\n([ \t]+)/.exec(like)?.[1] ?? '  '
    const text = `${JSON.stringify(settings, null, indent)}\n`
    return like.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text
  }

  async function status(): Promise<Connection> {
    try {
      const settings = parse(await readText(path))
      const hooksDisabled = settings['disableAllHooks'] === true
      if (!hasOurs(settings)) {
        return { state: 'disconnected', path, hooksDisabled }
      }
      // Compared per event, because the order of other hooks doesn't matter.
      const count = (from: Json, event: string): number => {
        const groups = readHooks(from)[event]
        const wanted = readHooks(withOurs({}))[event] as unknown[]
        return Array.isArray(groups)
          ? groups.filter((group) => isDeepStrictEqual(group, wanted[0])).length
          : 0
      }
      const complete = Object.keys(events).every((event) => count(settings, event) === 1)
      return { state: complete ? 'connected' : 'outdated', path, hooksDisabled }
    } catch (error) {
      return { state: 'disconnected', path, error: (error as Error).message }
    }
  }

  async function change(action: () => Promise<void>): Promise<Connection> {
    try {
      await action()
      return await status()
    } catch (error) {
      console.error('[setup] failed:', error)
      return { ...(await status()), error: (error as Error).message }
    }
  }

  return {
    status,
    connect: () =>
      change(async () => {
        const text = await readText(path)
        const settings = parse(text)
        const updated = withOurs(settings)
        // Only a file without this app's hooks is worth keeping as the original.
        if (!hasOurs(settings)) {
          if (text === undefined) await rm(backupPath, { force: true })
          else await copyFile(path, backupPath)
        }
        await replace(format(updated, text))
      }),
    disconnect: () =>
      change(async () => {
        const text = await readText(path)
        if (text === undefined) return
        const settings = parse(text)
        if (!hasOurs(settings)) return
        const remaining = withoutOurs(settings)
        const backup = await readText(backupPath)
        // Adding and removing the hooks can drop an empty list, so put the backup through the same.
        const unchanged =
          backup !== undefined && isDeepStrictEqual(withoutOurs(withOurs(parse(backup))), remaining)
        if (unchanged) {
          // Nothing else has changed, so restore the original exactly, formatting included.
          await replace(backup)
        } else if (backup === undefined && Object.keys(remaining).length === 0) {
          // The file held nothing but this app's hooks.
          await rm(path)
        } else {
          await replace(format(remaining, text))
        }
        await rm(backupPath, { force: true })
      })
  }
}
