import { answer, videos } from './companion.ts'
import type { Event, Talk } from './machine.ts'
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
  return () => xhr.abort()
}

/** What the server offers may change while the TV stays on. A server that does not answer changes nothing. */
export function discover(send: (event: Event) => void) {
  request('/api/companion', null, (data) => {
    if (data) send({ type: 'companion', on: fields(data).on === true })
  })
  request('/api/videos', null, (data) => {
    if (data) send({ type: 'videos', videos: videos(data) })
  })
}

export function ask(talk: Talk, records: Records, send: (event: Event) => void) {
  const turns = talk.turns
  const body = JSON.stringify({
    turns,
    today: { minutes: Math.round(records.seconds / 60), days: records.flowers.length },
    script: records.lang === 'zh-Hant' ? 'hant' : 'hans',
  })
  return request('/api/companion', body, (data) => send({ type: 'answer', turns, answer: answer(data) }))
}
