import type { RoutineId } from '../core/types.ts'
import { routineIds } from './programmes.ts'
import { fields } from './records.ts'

export interface Turn {
  from: 'friend' | 'me'
  text: string
}
export interface Reply {
  text: string
  start?: { routine: RoutineId; seated: boolean }
  voice?: string
}
export interface Answer {
  say: string
  choices: readonly Reply[]
  /** One clip per sentence. Empty when the household runs no voice service. */
  voice: readonly { text: string; url: string }[]
  /** Someone may be hurt. These words stay on the screen even when the server falls silent. */
  urgent: boolean
}

function localUrl(value: unknown): value is string {
  return typeof value === 'string' && /^\/[^/\\\s][^\\\s]*$/.test(value)
}

export function clip(value: unknown) {
  return localUrl(value) ? value : undefined
}

function line(text: unknown): text is string {
  return typeof text === 'string' && text.trim().length > 0 && Array.from(text).length <= 160
}

export function answer(data: unknown): Answer | null {
  const { say, choices, voice, urgent } = fields(data)
  if (!line(say) || !Array.isArray(choices) || choices.length !== 3) return null
  const replies: Reply[] = []
  for (const item of choices) {
    const { text, start, voice } = fields(item)
    if (!line(text)) return null
    if (!start) {
      replies.push({ text, voice: clip(voice) })
      continue
    }
    const target = fields(start)
    const routine = routineIds.find((id) => id === target.routine)
    if (!routine || typeof target.seated !== 'boolean') return null
    replies.push({ text, voice: clip(voice), start: { routine, seated: target.seated } })
  }
  const spoken: { text: string; url: string }[] = []
  for (const item of Array.isArray(voice) ? voice : []) {
    const { text, url } = fields(item)
    if (line(text) && localUrl(url)) spoken.push({ text, url })
  }
  return { say, choices: replies, voice: spoken, urgent: urgent === true }
}
