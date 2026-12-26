// Saves that never block play (2026-12-26, CrazyGames resubmission P0-1).
// Every write goes to the best storage that accepts it; the game always keeps
// a copy in memory, so a storage failure costs durability, never the session.
export type StorageApi = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear'>
/**
 * How long the last write lasts: `kept` across visits, `tab` until this tab
 * closes (survives a reload), `none` until the page reloads.
 */
export type SaveLevel = 'kept' | 'tab' | 'none'
export interface SaveLayer {
  api: () => StorageApi
  level: () => SaveLevel
}
/** Keys this game writes: `pmm.*` settings and ghosts, `motorville.*` profile. */
export const ownKey = /^(pmm\.|motorville\.)/
const order: Record<SaveLevel, number> = { none: 0, tab: 1, kept: 2 }

export class SaveStore implements StorageApi {
  /** What this session read or wrote; null marks a key known to be absent. */
  private memory = new Map<string, string | null>()
  private levels = new Map<string, SaveLevel>()
  private listeners = new Set<(level: SaveLevel) => void>()
  private last: SaveLevel | undefined
  constructor(private layers: SaveLayer[]) {}

  /** The level of the least durable value written so far (`kept` before any write). */
  get level(): SaveLevel {
    let worst: SaveLevel = 'kept'
    for (const level of this.levels.values()) if (order[level] < order[worst]) worst = level
    return worst
  }
  subscribe(listener: (level: SaveLevel) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  private report() {
    const level = this.level
    if (level === this.last) return
    this.last = level
    for (const listener of this.listeners) listener(level)
  }
  getItem(key: string) {
    if (this.memory.has(key)) return this.memory.get(key)!
    for (const layer of this.layers) {
      try {
        const value = layer.api().getItem(key)
        if (typeof value === 'string') {
          this.memory.set(key, value)
          return value
        }
      } catch {
        /* Blocked or disabled layer: ask the next one. */
      }
    }
    return null
  }
  private store(key: string, value: string) {
    let best: SaveLevel = 'none'
    for (const layer of this.layers) {
      const level = layer.level()
      if (order[level] <= order[best] && best !== 'none') continue
      try {
        const api = layer.api()
        api.setItem(key, value)
        // A shim that swallows writes must not count as saved.
        if (api.getItem(key) !== value) continue
        if (order[level] > order[best]) best = level
        if (best === 'kept') break
      } catch {
        /* Full, blocked or disabled: try the next layer. */
      }
    }
    this.levels.set(key, best)
  }
  /** Never throws; read `level` (or subscribe) to learn how well it was kept. */
  setItem(key: string, value: string) {
    this.memory.set(key, value)
    this.store(key, value)
    this.report()
  }
  removeItem(key: string) {
    this.memory.set(key, null)
    this.levels.delete(key)
    for (const layer of this.layers)
      try {
        layer.api().removeItem(key)
      } catch {
        /* Nothing stored there. */
      }
    this.report()
  }
  /** Writes everything from this session again; returns the new level. */
  retry(): SaveLevel {
    for (const [key, value] of this.memory) if (value !== null && this.levels.has(key)) this.store(key, value)
    this.report()
    return this.level
  }
  /** Drops the session copy so the next reads come from storage. */
  forget() {
    this.memory.clear()
    this.levels.clear()
    this.report()
  }
  clear() {
    this.forget()
    for (const layer of this.layers)
      try {
        layer.api().clear()
      } catch {
        /* Nothing stored there. */
      }
  }
}

/** A browser store limited to this game's keys: `clear` never touches the whole origin. */
export function ownStorage(get: () => Storage): StorageApi {
  return {
    getItem: (key) => get().getItem(key),
    setItem: (key, value) => get().setItem(key, value),
    removeItem: (key) => get().removeItem(key),
    clear: () => {
      const store = get()
      for (const key of Object.keys(store)) if (ownKey.test(key)) store.removeItem(key)
    },
  }
}
export function works(get: () => StorageApi) {
  try {
    const store = get(),
      key = 'pmm.probe'
    store.setItem(key, '1')
    const ok = store.getItem(key) === '1'
    store.removeItem(key)
    return ok
  } catch {
    return false
  }
}
/**
 * Last resort when the browser blocks storage for the frame: `window.name`
 * survives reloads and same-site navigation of this tab or iframe. Any name
 * the host page gave the frame stays in front of the marker.
 */
export function nameStorage(target: { name: string }): StorageApi {
  const mark = '\u0001driftfizz:'
  const split = () => {
    const at = target.name.indexOf(mark)
    return at < 0 ? [target.name, '{}'] : [target.name.slice(0, at), target.name.slice(at + mark.length)]
  }
  const read = (): Record<string, string> => {
    try {
      const value = JSON.parse(split()[1])
      return value && typeof value === 'object' ? value : {}
    } catch {
      return {}
    }
  }
  const write = (data: Record<string, string>) => {
    const host = split()[0]
    target.name = Object.keys(data).length ? host + mark + JSON.stringify(data) : host
  }
  return {
    getItem: (key) => read()[key] ?? null,
    setItem: (key, value) => write({ ...read(), [key]: value }),
    removeItem: (key) => {
      const data = read()
      delete data[key]
      write(data)
    },
    clear: () => write({}),
  }
}

const profileKey = 'motorville.profile.1'
const racesIn = (value: string | null) => {
  try {
    return Number(JSON.parse(value ?? 'null')?.races) || 0
  } catch {
    return 0
  }
}
/**
 * Moves progress a session had to keep in the browser (the SDK was blocked or
 * late) into the platform save. The platform copy wins unless the browser one
 * has finished more races. Copies are removed only once the platform has them.
 */
export function adoptFallback(platform: StorageApi, fallback: StorageApi, keys: readonly string[]) {
  let ahead = false
  try {
    ahead = racesIn(fallback.getItem(profileKey)) > racesIn(platform.getItem(profileKey))
  } catch {
    return false
  }
  let moved = false
  for (const key of keys)
    try {
      const value = fallback.getItem(key)
      if (value === null) continue
      if (ahead || platform.getItem(key) === null) {
        platform.setItem(key, value)
        if (platform.getItem(key) !== value) continue
        moved = true
      }
      fallback.removeItem(key)
    } catch {
      /* Leave the browser copy for the next visit. */
    }
  return moved
}
