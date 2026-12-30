import type { Copy } from '../i18n/types.ts'
import { cue } from './dance.ts'
import { actions, focus, type State } from './machine.ts'

export type Line = { url: string } | { text: string }

export function narration(before: State | null, state: State, copy: Copy): Line | null {
  const { screen, records } = state
  const previous = before?.screen
  const lang = records.lang.slice(0, 2)
  const clip = (id: string) => ({ url: `/voice/${lang}/${id}.mp3` })
  if (screen.at === 'play' && screen.focus === -1) {
    if (previous?.at !== 'play') return clip('ui-safety')
    const move = cue(screen, previous)
    return move ? clip(`m-${screen.routine.id}-${move.id}`) : null
  }
  if (screen.at === 'talk') {
    if (screen.answer === 'waiting') return null
    if (previous?.at !== 'talk' || screen.answer !== previous.answer) {
      const reply = screen.answer
      if (!reply) return clip('ui-offline')
      return reply.voice ? { url: reply.voice } : { text: reply.say }
    }
  }
  if (!records.care) return null
  const index = focus(state)
  if (
    before &&
    previous?.at === screen.at &&
    before.center === state.center &&
    focus(before) === index &&
    before.records.lang === records.lang &&
    before.records.care &&
    actions(before)[index] === actions(state)[index]
  )
    return null
  if (screen.at === 'square' && index === -1) {
    const id = state.stops[state.center]
    return (id && clip(id === 'cinema' ? 'ui-cinema' : `r-${id}`)) || null
  }
  if (screen.at === 'list') {
    const video = state.videos[index]
    return video ? { text: video.title } : null
  }
  if (screen.at === 'talk' && screen.answer && screen.answer !== 'waiting') {
    const choice = screen.answer.choices[index]
    return choice ? { text: choice.text } : null
  }
  const action = actions(state)[index]
  return action && copy.ui[action] ? clip(`ui-${action}`) : null
}

// Finish the current line. During a long key hold only the final selection still matters.
export function speaker(play: (line: Line) => Promise<void>) {
  let busy = false
  let pending: Line | null = null
  async function drain() {
    busy = true
    while (pending) {
      const line = pending
      pending = null
      try {
        await play(line)
      } catch {
        // Missing voices leave the written cue on screen.
      }
    }
    busy = false
  }
  return (line: Line | null) => {
    pending = line
    if (line && !busy) void drain()
  }
}
