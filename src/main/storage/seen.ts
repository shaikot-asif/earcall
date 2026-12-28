import Store from 'electron-store'
import type { Seen } from '../../shared/history'

export interface SeenStore {
  get(): Seen
  /** Marks one project as seen, or every project if no key is given. */
  mark(key?: string): void
}

/** Remembers which history the user has looked at. */
export function openSeen(): SeenStore {
  const store = new Store<Seen>({ name: 'seen' })
  // Nothing recorded before the first run counts as new.
  if (!store.has('all')) store.store = { all: Date.now(), projects: {} }
  const get = (): Seen => ({ all: store.get('all'), projects: store.get('projects') ?? {} })
  return {
    get,
    mark(key) {
      const now = Date.now()
      store.store =
        key === undefined
          ? { all: now, projects: {} }
          : { ...get(), projects: { ...get().projects, [key]: now } }
    }
  }
}
