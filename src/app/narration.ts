import { copy } from '../copy.ts'
import type { Answer } from './companion.ts'
import { cue } from './dance.ts'
import { actions, chosen, focus, here, type State } from './machine.ts'
import { type Programme, programmeId, title } from './programmes.ts'

/** A clip, words for the TV's own voice, or a clip with the words to fall back on. */
export interface Line {
  url?: string
  text?: string
}

function aloud(item: { text: string; voice?: string }): Line {
  return { text: item.text, url: item.voice }
}

function answered(answer: Answer, care: boolean): Line[] {
  const said: Line[] = answer.voice.length ? answer.voice.slice() : [{ text: answer.say }]
  const first = answer.choices[0]
  return care && first ? said.concat(aloud(first)) : said
}

/** What to say about the step from `before` to `state`. Null leaves the current line alone. */
export function narration(before: State | null, state: State): Line[] | null {
  const line = remark(before, state)
  return line && (Array.isArray(line) ? line : [line])
}

function remark(before: State | null, state: State): Line | Line[] | null {
  const { screen, records } = state
  const previous = before?.screen
  const clip = (id: string, text?: string) => ({ text, url: `/voice/${id}.mp3` })
  if (screen.at === 'play' && screen.focus === -1) {
    if (previous?.at !== 'play') return clip(screen.routine.prop === 'dumbbell' ? 'ui-weights' : 'ui-safety')
    const move = cue(screen, previous)
    if (move) return clip(`m-${screen.routine.id}-${move.id}`)
    if (records.care) {
      const rest = screen.track.starts.findIndex(
        (start, i) => i > 0 && previous.beat < start - 8 && screen.beat >= start - 8,
      )
      if (rest > 0) return clip(`ui-rest-${1 + ((rest - 1) % 3)}`)
      if (screen.pace !== previous.pace) return clip(`ui-${screen.pace}`)
    }
    return null
  }
  if (screen.at === 'talk') {
    if (screen.answer === 'waiting') return null
    if (previous?.at !== 'talk' || screen.answer !== previous.answer) {
      if (screen.answer) return answered(screen.answer, records.care)
      return records.care ? [clip('ui-offline'), clip('ui-talk')] : clip('ui-offline')
    }
  }
  if (screen.at === 'square' && previous?.at === 'square' && before) {
    if (records.care !== before.records.care) {
      const mode = records.care ? 'care' : 'careOff'
      return clip(`ui-${mode}`, copy.ui[mode])
    }
    if (records.care && records.seated !== before.records.seated) {
      const mode = screen.option === 'stand' ? 'sit' : 'stand'
      return clip(`ui-${mode}`, copy.ui[mode])
    }
  }
  if (!records.care) {
    if (screen.at === 'done' && previous?.at !== 'done')
      return clip(screen.rest ? 'ui-enough' : `ui-done-${1 + (records.flowers.length % 4)}`)
    return null
  }
  const index = focus(state)
  if (
    before &&
    previous?.at === screen.at &&
    here(before).id === here(state).id &&
    focus(before) === index &&
    before.records.care &&
    actions(before)[index] === actions(state)[index] &&
    (screen.at !== 'square' || index !== -1 || programmeId(chosen(before)) === programmeId(chosen(state)))
  )
    return null
  function announce(item: Programme) {
    const text = title(item)
    if (item.kind === 'film' && (item.film.voice || !item.film.cover)) return { text, url: item.film.voice }
    return clip(programmeId(item), text)
  }
  if (screen.at === 'square' && index === -1) {
    const { id, name, set } = here(state)
    const category = clip(set ? `r-${id}` : `ui-${id}`, name)
    const item = chosen(state)
    if (item.kind === 'set')
      return records.moves[item.routine.id] ? [category, clip('ui-resume', copy.ui.resume)] : category
    if (before && previous?.at === 'square' && here(before).id === id && focus(before) === -1)
      return announce(item)
    return [category, announce(item)]
  }
  if (screen.at === 'list') {
    const item = here(state).items[index]
    if (!item) return null
    const name = announce(item)
    return screen.failed ? [{ text: copy.ui.unavailable }, name] : name
  }
  if (screen.at === 'talk' && screen.answer && screen.answer !== 'waiting') {
    const choice = screen.answer.choices[index]
    return choice ? aloud(choice) : null
  }
  const action = actions(state)[index]
  if (action === 'fromStart') return clip('ui-again', copy.ui.fromStart)
  return action ? clip(`ui-${action}`, copy.ui[action]) : null
}

// Finish the current line. During a long key hold only the final selection still matters.
export function speaker(play: (line: Line) => Promise<void>) {
  let busy = false
  let pending: Line[] = []
  async function drain() {
    busy = true
    for (let line = pending.shift(); line; line = pending.shift()) {
      try {
        await play(line)
      } catch {
        // Missing voices leave the written cue on screen.
      }
    }
    busy = false
  }
  return (lines: Line[]) => {
    pending = lines
    if (!busy) void drain()
  }
}
