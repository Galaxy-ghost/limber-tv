import type { RoutineId } from '../core/types.ts'
import { fields, order } from './records.ts'

export interface Video {
  title: string
  url: string
}
export interface Turn {
  from: 'friend' | 'me'
  text: string
}
export interface Reply {
  text: string
  start?: { routine: RoutineId; seated: boolean }
}
export interface Answer {
  say: string
  choices: readonly Reply[]
  voice?: string
}

function localUrl(value: unknown): value is string {
  return typeof value === 'string' && /^\/[^/\\]/.test(value)
}

export function videos(data: unknown): Video[] {
  const list = fields(data).videos
  if (!Array.isArray(list)) return []
  const result: Video[] = []
  for (const item of list) {
    const { title, url } = fields(item)
    if (typeof title === 'string' && title.trim() && localUrl(url)) result.push({ title, url })
  }
  return result
}

function line(text: unknown): text is string {
  return typeof text === 'string' && text.trim().length > 0 && Array.from(text).length <= 160
}

export function answer(data: unknown): Answer | null {
  const { say, choices, voice } = fields(data)
  if (!line(say) || !Array.isArray(choices) || choices.length !== 3) return null
  const replies: Reply[] = []
  for (const item of choices) {
    const { text, start } = fields(item)
    if (!line(text)) return null
    if (!start) {
      replies.push({ text })
      continue
    }
    const target = fields(start)
    const routine = order.find((id) => id === target.routine)
    if (!routine || typeof target.seated !== 'boolean') return null
    replies.push({ text, start: { routine, seated: target.seated } })
  }
  return { say, choices: replies, voice: localUrl(voice) ? voice : undefined }
}
