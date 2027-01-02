import { answer, clip } from './companion.ts'
import type { Event, Talk } from './machine.ts'
import { type Film, type Shelves, stopIds } from './programmes.ts'
import { fields, type Records } from './records.ts'

// XMLHttpRequest supports cancellation and a deadline even on Chrome 53.
function request(url: string, body: string | null, receive: (data: unknown) => void) {
  const xhr = new XMLHttpRequest()
  try {
    xhr.open(body ? 'POST' : 'GET', url)
    xhr.responseType = 'json'
    xhr.timeout = 10000
    if (body) xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.onloadend = () => receive(xhr.status === 200 ? xhr.response : null)
    xhr.send(body)
  } catch {
    receive(null)
  }
  return () => {
    xhr.onloadend = null
    xhr.abort()
  }
}

function catalogue(data: unknown): Shelves | null {
  const shelves = fields(data).shelves
  if (!Array.isArray(shelves)) return null
  const result: Shelves = {}
  const seen = new Set<string>()
  for (const shelf of shelves) {
    const row = fields(shelf)
    const stop = stopIds.find((id) => id === row.id)
    if (!stop || result[stop] || !Array.isArray(row.films)) continue
    const films: Film[] = []
    for (const item of row.films) {
      const { id, title, url, cover, seconds, voice } = fields(item)
      if (typeof id !== 'string' || !id.trim() || seen.has(id) || typeof title !== 'string' || !title.trim())
        continue
      if (typeof url !== 'string') continue
      const sound = clip(voice)
      if (stop === 'cinema') {
        if (!/^\/videos\/[^/\\?#\s]+$/.test(url)) continue
        films.push({ id, title: title.trim().replace(/\s+/g, ' '), url, seconds: 0, voice: sound })
      } else {
        if (!/^[a-zA-Z0-9_-]+$/.test(id) || url !== `/films/${id}` || cover !== `/covers/${id}.webp`) continue
        if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) continue
        films.push({ id, title: title.trim().replace(/\s+/g, ' '), url, seconds, cover, voice: sound })
      }
      seen.add(id)
    }
    if (films.length) result[stop] = films
  }
  return result
}

/** What the server offers may change while the TV stays on. A server that does not answer changes nothing. */
export function discover(send: (event: Event) => void) {
  const cancelCompanion = request('/api/companion', null, (data) => {
    if (data) send({ type: 'companion', on: fields(data).on === true })
  })
  const cancelFilms = request('/api/films', null, (data) => {
    const shelves = catalogue(data)
    if (shelves) send({ type: 'catalogue', shelves })
    else if (!navigator.onLine) send({ type: 'catalogue', shelves: {} })
  })
  return () => {
    cancelCompanion()
    cancelFilms()
  }
}

export function ask(talk: Talk, records: Records, send: (event: Event) => void) {
  const turns = talk.turns
  const body = JSON.stringify({
    turns,
    today: { minutes: Math.round(records.seconds / 60), days: records.flowers.length },
  })
  return request('/api/companion', body, (data) => send({ type: 'answer', turns, answer: answer(data) }))
}
