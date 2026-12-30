import { parseRecords, type Records } from './records.ts'

const key = 'limber.v1'

function read(name: 'localStorage' | 'sessionStorage') {
  try {
    const raw = window[name].getItem(key)
    if (raw) return parseRecords(JSON.parse(raw))
  } catch {
    // Some TV webviews deny access to the storage object itself.
  }
  return null
}

/** The Android app keeps one record for the home server and for its own offline copy, which are two origins. */
interface Shell {
  load(): string
  save(json: string): void
}
declare global {
  interface Window {
    limberShell?: Shell
  }
}

function shell() {
  try {
    const raw = window.limberShell?.load()
    if (raw) return parseRecords(JSON.parse(raw))
  } catch {
    // Without the shell each origin remembers for itself.
  }
  return null
}

export function restore() {
  const saved = read('localStorage')
  const recent = shell() ?? read('sessionStorage')
  if (!recent || !saved) return recent ?? saved
  return { ...recent, flowers: Array.from(new Set(saved.flowers.concat(recent.flowers))) }
}

export function save(records: Records) {
  const json = JSON.stringify(records)
  window.limberShell?.save(json)
  try {
    localStorage.setItem(key, json)
  } catch {
    try {
      sessionStorage.setItem(key, json)
    } catch {
      // Keep the in-memory record even if both stores are unavailable.
    }
    return
  }
  try {
    sessionStorage.removeItem(key)
  } catch {}
}

// A date is its own key, so two TV tabs cannot replace each other's flowers.
// IndexedDB has a separate quota from localStorage and opens after the first paint.
export function flowerBook(initial: readonly string[], recover: (days: readonly string[]) => void) {
  const missing = new Set(initial)
  let db: IDBDatabase | null = null

  function remember(days: readonly string[]) {
    for (const day of days) missing.add(day)
    if (!db || !missing.size) return
    try {
      const store = db.transaction('flowers', 'readwrite').objectStore('flowers')
      for (const day of missing) store.put(true, day)
      missing.clear()
    } catch {
      // Private browsers can revoke storage while a session is active.
    }
  }

  try {
    const request = indexedDB.open('limber', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('flowers')
    request.onsuccess = () => {
      db = request.result
      const query = db.transaction('flowers').objectStore('flowers').getAllKeys()
      query.onsuccess = () => {
        const saved = parseRecords({ flowers: query.result }).flowers
        for (const day of saved) missing.delete(day)
        remember([])
        recover(saved)
      }
    }
  } catch {
    // The synchronous record still works without IndexedDB.
  }
  return remember
}
