import type { Routine, RoutineId } from '../core/types.ts'
import type { UiCopy } from '../i18n/types.ts'
import type { Answer, Turn, Video } from './companion.ts'
import { advance, begin, changeSeat, type Dance, seek } from './dance.ts'
import type { StopId, Tap } from './model.ts'
import { languages, order, type Records, recordDay } from './records.ts'
import type { Key } from './remote.ts'

type Option = 'sit' | 'stand' | 'care' | 'careOff' | 'talk' | 'language'
interface Square {
  at: 'square'
  option: Option | null
  offset: number
  since: number
}
interface Done {
  at: 'done'
  routine: Routine
  seconds: number
  since: number
  focus: number
  rest: boolean
}
export interface Talk {
  at: 'talk'
  turns: readonly Turn[]
  answer: Answer | null | 'waiting'
  /** The urgent words this turn follows, to go back to when no answer comes. */
  urgent: Answer | null
  focus: number
}
interface List {
  at: 'list'
  focus: number
}
export interface Film {
  at: 'film'
  video: Video
  time: number
  length: number
  focus: number
  seek: number
}
type Screen = Square | Dance | Done | Talk | List | Film

export interface State {
  screen: Screen
  records: Records
  routines: readonly Routine[]
  stops: readonly StopId[]
  center: number
  companion: boolean
  videos: readonly Video[]
  activity: number
  lastInput: number
  lastMove: number
}
export type Event =
  | { type: 'key'; key: Key; held: number }
  | { type: 'tap'; tap: Tap }
  | { type: 'tick'; beat: number; day: string }
  | { type: 'sleep' }
  | { type: 'flowers'; days: readonly string[] }
  | { type: 'videos'; videos: readonly Video[] }
  | { type: 'companion'; on: boolean }
  | { type: 'answer'; turns: readonly Turn[]; answer: Answer | null }
  | { type: 'position'; time: number; length: number }
  | { type: 'ended' | 'failed' }

function square(): Square {
  return { at: 'square', option: null, offset: 0, since: 0 }
}

export function initial(registry: Partial<Record<RoutineId, Routine>>, records: Records, now: number): State {
  const routines = order.map((id) => registry[id]).filter((r): r is Routine => !!r?.moves.length)
  const stops = routines.map((r) => r.id)
  return {
    screen: square(),
    routines,
    stops,
    center: Math.max(0, stops.indexOf(records.last)),
    records,
    companion: false,
    videos: [],
    activity: 0,
    lastInput: now,
    lastMove: now,
  }
}

export function seated(state: State, routine: Routine) {
  return routine.posture === 'chair' || !!state.records.seated[routine.id]
}

function options(state: State) {
  const { care, lang } = state.records
  const choices: Option[] = []
  const routine = state.routines[state.center]
  if (routine?.posture === 'stand') choices.push(seated(state, routine) ? 'stand' : 'sit')
  choices.push(care ? 'careOff' : 'care')
  if (state.companion && lang.startsWith('zh')) choices.push('talk')
  choices.push('language')
  return choices
}

export function actions(state: State): readonly (keyof UiCopy)[] {
  const screen = state.screen
  switch (screen.at) {
    case 'square':
      return options(state)
    case 'play':
      return screen.routine.posture === 'chair'
        ? ['resume', 'again', 'home']
        : ['resume', 'again', seated(state, screen.routine) ? 'stand' : 'sit', 'home']
    case 'done':
      return screen.rest ? ['home', 'more'] : ['more', 'home']
    case 'film':
      return ['resume', 'cinema']
    case 'talk':
      return ['talk', 'sit', 'home']
    case 'list':
      return []
  }
}

export function focus(state: State) {
  const screen = state.screen
  if (screen.at !== 'square') return screen.focus
  return screen.option ? options(state).indexOf(screen.option) : -1
}

function wrap(index: number, length: number) {
  return length ? ((index % length) + length) % length : 0
}

function start(state: State, routine: Routine, sit: boolean): State {
  const id = routine.id
  const seat = sit || routine.posture === 'chair'
  const records = {
    ...state.records,
    last: id,
    seated: { ...state.records.seated, [id]: seat },
  }
  return {
    ...state,
    center: state.stops.indexOf(id),
    records,
    screen: begin(routine, seat, records.care, records.pace[id] ?? 'normal'),
  }
}

function nextRoutine(state: State, previous: Routine) {
  const { routines, center } = state
  for (let step = 1; step < routines.length; step++) {
    const r = routines[wrap(center + step, routines.length)]
    if (r && (previous.bpm < 90 || r.bpm < 90)) return r
  }
  return routines[wrap(center + 1, routines.length)] ?? previous
}

function toggleSeat(state: State, routine: Routine) {
  return { ...state.records, seated: { ...state.records.seated, [routine.id]: !seated(state, routine) } }
}

function enterSquare(state: State, screen: Square): State {
  const { records } = state
  const r = state.routines[state.center]
  switch (screen.option) {
    case null:
      if (r) return start(state, r, seated(state, r))
      return state.videos.length ? { ...state, screen: { at: 'list', focus: 0 } } : state
    case 'care':
    case 'careOff':
      return {
        ...state,
        records: { ...records, care: !records.care },
        screen: { ...screen, option: records.care ? 'care' : 'careOff' },
      }
    case 'sit':
    case 'stand':
      return r
        ? {
            ...state,
            records: toggleSeat(state, r),
            screen: { ...screen, option: screen.option === 'sit' ? 'stand' : 'sit' },
          }
        : state
    case 'language':
      return {
        ...state,
        records: {
          ...records,
          lang: languages[wrap(languages.indexOf(records.lang) + 1, languages.length)] ?? 'zh-Hans',
        },
      }
    case 'talk':
      return { ...state, screen: { at: 'talk', turns: [], answer: 'waiting', urgent: null, focus: -1 } }
  }
}

function respond(state: State, talk: Talk): State {
  const { answer, focus } = talk
  if (answer === 'waiting') return state
  if (!answer) {
    const routine = state.routines[state.center] ?? state.routines[0]
    if (focus === 2) return { ...state, screen: square() }
    if (focus === 1 && routine) return start(state, routine, true)
    return { ...state, screen: { at: 'talk', turns: [], answer: 'waiting', urgent: null, focus: -1 } }
  }
  const reply = answer.choices[focus]
  if (!reply) return state
  if (reply.start) {
    const routine = state.routines.find((r) => r.id === reply.start?.routine)
    return routine ? start(state, routine, reply.start.seated) : { ...state, screen: square() }
  }
  const turns: Turn[] = [
    ...talk.turns.slice(-10),
    { from: 'friend', text: answer.say },
    { from: 'me', text: reply.text },
  ]
  const urgent = answer.urgent ? answer : null
  return { ...state, screen: { at: 'talk', turns, answer: 'waiting', urgent, focus: -1 } }
}

function leaveFilm(state: State, film: Film, ended: boolean): State {
  const focus = state.videos.indexOf(film.video)
  const films = { ...state.records.films, [film.video.url]: ended ? 0 : film.time }
  return { ...state, records: { ...state.records, films }, screen: { at: 'list', focus } }
}

function select(state: State): State {
  const { screen } = state
  const action = actions(state)[focus(state)]
  switch (screen.at) {
    case 'square':
      return enterSquare(state, screen)
    case 'play':
      if (screen.focus < 0) return { ...state, screen: { ...screen, focus: 0 } }
      if (action === 'again') return { ...state, screen: seek(screen, 0) }
      if (action === 'home') return { ...state, screen: square() }
      if (action === 'resume') return { ...state, screen: { ...screen, focus: -1 } }
      return {
        ...state,
        records: toggleSeat(state, screen.routine),
        screen: {
          ...changeSeat(screen, !seated(state, screen.routine), state.records.care),
          focus: -1,
        },
      }
    case 'done': {
      if (action === 'home') return { ...state, screen: square() }
      const next = nextRoutine(state, screen.routine)
      return start(state, next, seated(state, screen.routine) || seated(state, next))
    }
    case 'talk':
      return respond(state, screen)
    case 'list': {
      const video = state.videos[screen.focus]
      if (!video) return state
      const time = state.records.films[video.url] ?? 0
      return { ...state, screen: { at: 'film', video, time, length: 0, focus: -1, seek: 0 } }
    }
    case 'film':
      if (action === 'cinema') return leaveFilm(state, screen, false)
      return { ...state, screen: { ...screen, focus: screen.focus < 0 ? 0 : -1 } }
  }
}

function pause(state: State): State {
  const { screen } = state
  if ((screen.at === 'play' || screen.at === 'film') && screen.focus < 0)
    return { ...state, screen: { ...screen, focus: 0 } }
  return state
}

function back(state: State): State {
  const { screen } = state
  if (screen.at === 'square') return screen.option ? { ...state, screen: { ...screen, option: null } } : state
  if (screen.at === 'film') return leaveFilm(state, screen, false)
  if (screen.at === 'play' && screen.focus < 0) return pause(state)
  return { ...state, screen: square() }
}

export function position(state: State, now: number) {
  const { screen } = state
  if (screen.at !== 'square' || !screen.offset) return state.center
  const t = Math.min(1, Math.max(0, (now - screen.since) / 340))
  return state.center + screen.offset * (1 - t * t * (3 - 2 * t))
}

function walk(state: State, step: number, now: number): State {
  const n = state.stops.length
  if (n < 2) return state
  const offset = position(state, now) - state.center - step
  return {
    ...state,
    center: wrap(state.center + step, n),
    screen: { at: 'square', option: null, offset, since: now },
  }
}

function choose(state: State, index: number): State {
  const { screen } = state
  if (screen.at === 'square') {
    const option = options(state)[index]
    return option ? { ...state, screen: { ...screen, option } } : state
  }
  const length = screen.at === 'list' ? state.videos.length : actions(state).length
  if (screen.focus < 0 || index < 0 || index >= length) return state
  return { ...state, screen: { ...screen, focus: index } }
}

function tap(state: State, hit: Tap, now: number): State {
  if (hit.on === 'choice') {
    const chosen = choose(state, hit.index)
    return chosen === state ? state : select(chosen)
  }
  if (hit.on === 'stop') {
    if (state.screen.at !== 'square' || !state.stops[hit.index]) return state
    const distance = hit.index - state.center
    const n = state.stops.length
    if (distance)
      return walk(state, Math.abs(distance) > n / 2 ? distance - Math.sign(distance) * n : distance, now)
    return select({ ...state, screen: square() })
  }
  if (state.screen.at === 'square') return select({ ...state, screen: square() })
  if (state.screen.at === 'play' || state.screen.at === 'film')
    return state.screen.focus < 0 ? pause(state) : select(choose(state, 0))
  return state
}

const paces = ['slow', 'normal', 'lively'] as const

function press(state: State, key: Key, held: number, now: number): State {
  const { screen } = state
  if (key === 'back') return back(state)
  if (key === 'ok') return select(state)
  if (key === 'pause') return pause(state)
  if (key === 'play' || key === 'toggle') {
    if (screen.at === 'play' || screen.at === 'film') {
      if (screen.focus >= 0) return select(choose(state, 0))
      return key === 'toggle' ? pause(state) : state
    }
    return screen.at === 'list' || (screen.at === 'square' && !screen.option) ? select(state) : state
  }
  const horizontal = key === 'left' || key === 'right'
  const step = key === 'left' || key === 'up' ? -1 : 1
  if (screen.at === 'square') {
    if (key === 'up') return back(state)
    if (key === 'down' && !screen.option) return choose(state, 0)
    if (!screen.option) return walk(state, step, now)
    return choose(state, wrap(focus(state) + step, options(state).length))
  }
  if (screen.at === 'play' && screen.focus < 0) {
    if (horizontal) return { ...state, screen: seek(screen, step) }
    const pace = paces[Math.max(0, Math.min(2, paces.indexOf(screen.pace) - step))] ?? 'normal'
    const records = { ...state.records, pace: { ...state.records.pace, [screen.routine.id]: pace } }
    return { ...state, records, screen: { ...screen, pace, noteUntil: now + 1800 } }
  }
  if (screen.at === 'film' && horizontal) {
    const jump = held >= 3000 ? 120 : held >= 1200 ? 45 : 15
    const time = Math.max(0, Math.min(screen.length || Infinity, screen.time + step * jump))
    return { ...state, screen: { ...screen, time, seek: screen.seek + 1 } }
  }
  const size = screen.at === 'list' ? state.videos.length : actions(state).length
  return choose(state, wrap(screen.focus + step, size))
}

function tick(state: State, beat: number, day: string, now: number): State {
  const { screen } = state
  if (screen.at === 'done' && now - state.lastInput >= 60000) return { ...state, screen: square() }
  if (screen.at !== 'play' || screen.focus >= 0) {
    if (!day || (!state.records.pending && day === state.records.day)) return state
    return { ...state, records: recordDay(state.records, day, false) }
  }
  const next = advance(screen, beat)
  if (next === screen) return state
  const earned = screen.moved < screen.required && next.moved >= next.required
  const delta = next.seconds - screen.seconds
  const records = recordDay(state.records, day, earned)
  const activity = (now - state.lastMove > 300000 ? 0 : state.activity) + delta
  const finished = next.beat >= next.track.totalBeats
  return {
    ...state,
    activity,
    lastMove: delta ? now : state.lastMove,
    records: { ...records, seconds: records.seconds + delta },
    lastInput: finished ? now : state.lastInput,
    screen: finished
      ? {
          at: 'done',
          routine: next.routine,
          seconds: next.seconds,
          since: now,
          focus: 0,
          rest: activity >= 1800,
        }
      : next,
  }
}

export function reduce(state: State, event: Event, now: number): State {
  const { screen } = state
  switch (event.type) {
    case 'key':
      return press({ ...state, lastInput: now }, event.key, event.held, now)
    case 'tap':
      return tap({ ...state, lastInput: now }, event.tap, now)
    case 'tick':
      return tick(state, event.beat, event.day, now)
    case 'sleep':
      return pause(state)
    case 'flowers': {
      const saved = state.records.flowers
      const flowers = Array.from(new Set(saved.concat(event.days)))
      if (flowers.length === saved.length) return state
      return { ...state, records: { ...state.records, flowers } }
    }
    case 'companion':
      return event.on === state.companion ? state : { ...state, companion: event.on }
    case 'videos': {
      const { videos } = event
      if (screen.at === 'list' || screen.at === 'film') return state
      if (JSON.stringify(videos) === JSON.stringify(state.videos)) return state
      const stops: StopId[] = state.routines.map((r) => r.id)
      if (videos.length) stops.push('cinema')
      return { ...state, videos, stops, center: Math.min(state.center, stops.length - 1) }
    }
    case 'answer': {
      if (screen.at !== 'talk' || screen.turns !== event.turns || screen.answer !== 'waiting') return state
      const answer = event.answer?.choices.some((c) => c.start && !state.stops.includes(c.start.routine))
        ? null
        : event.answer
      return { ...state, screen: { ...screen, answer: answer ?? screen.urgent, focus: 0 } }
    }
    case 'position':
      return screen.at === 'film'
        ? { ...state, screen: { ...screen, time: event.time, length: event.length } }
        : state
    case 'failed':
    case 'ended':
      return screen.at === 'film' ? leaveFilm(state, screen, event.type === 'ended') : state
  }
}
