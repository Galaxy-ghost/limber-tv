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

export function restore() {
  const saved = read('localStorage')
  const recent = read('sessionStorage')
  if (!recent || !saved) return recent ?? saved ?? parseRecords(null)
  return { ...recent, flowers: Array.from(new Set(saved.flowers.concat(recent.flowers))) }
}

export function save(records: Records) {
  const json = JSON.stringify(records)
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
